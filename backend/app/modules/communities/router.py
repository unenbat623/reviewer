from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import get_current_user, get_optional_user
from app.modules.communities.models import Community, CommunityMember, PollVote, Post
from app.modules.identity.models import User
from app.modules.identity.router import UserOut

router = APIRouter(tags=["communities"])


class CommunityOut(BaseModel):
    id: str
    slug: str
    name: str
    description: str | None
    member_count: int
    category_slug: str | None = None
    is_member: bool = False

    class Config:
        from_attributes = True


class PostIn(BaseModel):
    kind: str = Field("discussion", pattern="^(discussion|question|poll)$")
    title: str = Field(min_length=1, max_length=200)
    body: str | None = None
    poll_options: list[str] | None = None


class PollState(BaseModel):
    options: list[str]
    counts: list[int]
    total: int
    my_vote: int | None = None


class PostOut(BaseModel):
    id: str
    kind: str
    title: str
    body: str | None
    created_at: datetime
    user: UserOut
    poll: PollState | None = None

    class Config:
        from_attributes = True


def _poll_state(db: Session, post: Post, viewer: User | None) -> PollState | None:
    if post.kind != "poll" or not post.poll_options:
        return None
    counts = [0] * len(post.poll_options)
    for (idx,) in db.execute(select(PollVote.option_index).where(PollVote.post_id == post.id)):
        if 0 <= idx < len(counts):
            counts[idx] += 1
    my_vote = None
    if viewer:
        row = db.get(PollVote, (post.id, viewer.id))
        my_vote = row.option_index if row else None
    return PollState(options=post.poll_options, counts=counts, total=sum(counts), my_vote=my_vote)


def _post_out(db: Session, post: Post, viewer: User | None) -> PostOut:
    out = PostOut.model_validate(post)
    out.poll = _poll_state(db, post, viewer)
    return out


def _get_community(db: Session, slug: str) -> Community:
    c = db.scalar(select(Community).where(Community.slug == slug))
    if c is None:
        raise HTTPException(404, "Community not found")
    return c


@router.get("/communities", response_model=list[CommunityOut])
def list_communities(db: Session = Depends(get_db), viewer: User | None = Depends(get_optional_user)):
    from app.modules.catalog.models import Category

    result = []
    for c in db.scalars(select(Community).order_by(Community.member_count.desc())).all():
        out = CommunityOut.model_validate(c)
        if c.category_id:
            cat = db.get(Category, c.category_id)
            out.category_slug = cat.slug if cat else None
        out.is_member = bool(viewer and db.get(CommunityMember, (c.id, viewer.id)))
        result.append(out)
    return result


@router.post("/communities/{slug}/join", status_code=204)
def toggle_join(slug: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    c = _get_community(db, slug)
    existing = db.get(CommunityMember, (c.id, user.id))
    if existing:
        db.delete(existing)
        c.member_count = max(0, c.member_count - 1)
    else:
        db.add(CommunityMember(community_id=c.id, user_id=user.id))
        c.member_count += 1
    db.commit()


@router.get("/communities/{slug}", response_model=CommunityOut)
def get_community(slug: str, db: Session = Depends(get_db), viewer: User | None = Depends(get_optional_user)):
    from app.modules.catalog.models import Category

    c = _get_community(db, slug)
    out = CommunityOut.model_validate(c)
    if c.category_id:
        cat = db.get(Category, c.category_id)
        out.category_slug = cat.slug if cat else None
    out.is_member = bool(viewer and db.get(CommunityMember, (c.id, viewer.id)))
    return out


@router.get("/communities/{slug}/posts", response_model=list[PostOut])
def list_posts(
    slug: str, db: Session = Depends(get_db), viewer: User | None = Depends(get_optional_user)
):
    c = _get_community(db, slug)
    posts = db.scalars(
        select(Post).where(Post.community_id == c.id).order_by(Post.created_at.desc()).limit(50)
    ).unique().all()
    return [_post_out(db, p, viewer) for p in posts]


@router.post("/communities/{slug}/posts", response_model=PostOut, status_code=201)
def create_post(
    slug: str, data: PostIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    c = _get_community(db, slug)
    if data.kind == "poll":
        opts = [o.strip() for o in (data.poll_options or []) if o.strip()]
        if len(opts) < 2:
            raise HTTPException(422, "A poll needs at least 2 options")
        data.poll_options = opts[:6]
    post = Post(
        community_id=c.id,
        user_id=user.id,
        kind=data.kind,
        title=data.title.strip(),
        body=data.body,
        poll_options=data.poll_options if data.kind == "poll" else None,
    )
    db.add(post)
    user.xp += 10
    db.commit()
    return _post_out(db, db.get(Post, post.id), user)


@router.post("/posts/{post_id}/poll-vote", response_model=PostOut)
def poll_vote(
    post_id: str,
    data: dict,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    post = db.get(Post, post_id)
    if post is None or post.kind != "poll" or not post.poll_options:
        raise HTTPException(404, "Poll not found")
    idx = data.get("option_index")
    if not isinstance(idx, int) or not 0 <= idx < len(post.poll_options):
        raise HTTPException(422, "Invalid option_index")
    existing = db.get(PollVote, (post_id, user.id))
    if existing:
        existing.option_index = idx
    else:
        db.add(PollVote(post_id=post_id, user_id=user.id, option_index=idx))
        user.xp += 5
    db.commit()
    return _post_out(db, post, user)
