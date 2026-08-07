import re
import secrets

import jwt as pyjwt
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.security import create_access_token, get_current_user, hash_password, verify_password
from app.modules.identity.models import User

router = APIRouter(tags=["auth"])

USERNAME_RE = re.compile(r"^[a-z0-9_]{3,30}$")

_google_jwks: pyjwt.PyJWKClient | None = None


def _google_key(token: str):
    global _google_jwks
    if _google_jwks is None:
        _google_jwks = pyjwt.PyJWKClient("https://www.googleapis.com/oauth2/v3/certs")
    return _google_jwks.get_signing_key_from_jwt(token).key


def _unique_username(db: Session, base: str) -> str:
    stem = re.sub(r"[^a-z0-9_]", "", base.lower())[:24] or "user"
    if len(stem) < 3:
        stem = f"user_{stem}"
    candidate = stem
    n = 1
    while db.scalar(select(User).where(func.lower(User.username) == candidate)):
        n += 1
        candidate = f"{stem}{n}"
    return candidate


class RegisterIn(BaseModel):
    username: str
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    display_name: str | None = None


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: str
    username: str
    display_name: str
    avatar_url: str | None
    bio: str | None
    is_verified: bool
    trust_score: float
    level: int
    xp: int

    class Config:
        from_attributes = True


class AuthOut(BaseModel):
    token: str
    user: UserOut


@router.post("/auth/register", response_model=AuthOut, status_code=201)
def register(data: RegisterIn, db: Session = Depends(get_db)):
    username = data.username.lower().strip()
    if not USERNAME_RE.match(username):
        raise HTTPException(422, "Username must be 3-30 chars: a-z, 0-9, underscore")
    exists = db.scalar(
        select(User).where((func.lower(User.username) == username) | (func.lower(User.email) == data.email.lower()))
    )
    if exists:
        raise HTTPException(409, "Username or email already taken")
    user = User(
        username=username,
        email=data.email.lower(),
        password_hash=hash_password(data.password),
        display_name=data.display_name or username,
    )
    db.add(user)
    db.commit()
    return AuthOut(token=create_access_token(user.id), user=UserOut.model_validate(user))


@router.post("/auth/login", response_model=AuthOut)
def login(data: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(func.lower(User.email) == data.email.lower()))
    if user is None or not verify_password(data.password, user.password_hash):
        raise HTTPException(401, "Invalid email or password")
    return AuthOut(token=create_access_token(user.id), user=UserOut.model_validate(user))


class GoogleIn(BaseModel):
    credential: str  # ID token from Google Identity Services


@router.post("/auth/google", response_model=AuthOut)
def google_login(data: GoogleIn, db: Session = Depends(get_db)):
    if not settings.google_client_id:
        raise HTTPException(501, "Google Sign-In is not configured (set GOOGLE_CLIENT_ID)")
    try:
        payload = pyjwt.decode(
            data.credential,
            _google_key(data.credential),
            algorithms=["RS256"],
            audience=settings.google_client_id,
        )
    except pyjwt.PyJWTError:
        raise HTTPException(401, "Invalid Google credential")
    if payload.get("iss") not in ("https://accounts.google.com", "accounts.google.com"):
        raise HTTPException(401, "Invalid Google credential")
    email = payload.get("email", "").lower()
    if not email or not payload.get("email_verified"):
        raise HTTPException(401, "Google account has no verified email")

    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if user is None:
        user = User(
            username=_unique_username(db, email.split("@")[0]),
            email=email,
            password_hash=hash_password(secrets.token_urlsafe(32)),
            display_name=payload.get("name") or email.split("@")[0],
            avatar_url=payload.get("picture"),
            is_verified=True,
        )
        db.add(user)
        db.commit()
    elif not user.avatar_url and payload.get("picture"):
        user.avatar_url = payload["picture"]
        db.commit()
    return AuthOut(token=create_access_token(user.id), user=UserOut.model_validate(user))


class ProfilePatch(BaseModel):
    display_name: str | None = Field(None, min_length=1, max_length=80)
    bio: str | None = Field(None, max_length=500)
    avatar_url: str | None = Field(None, max_length=1000)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user


@router.patch("/me", response_model=UserOut)
def update_me(data: ProfilePatch, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(user, field, value)
    db.commit()
    return user


@router.get("/auth/config")
def auth_config():
    """Public capabilities — the frontend uses this to toggle optional features."""
    return {
        "google_client_id": settings.google_client_id,
        "copilot": bool(settings.anthropic_api_key),
    }
