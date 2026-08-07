import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile

from app.core.security import get_current_user

router = APIRouter(tags=["media"])

UPLOAD_DIR = Path(__file__).resolve().parents[3] / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

ALLOWED = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
}
MAX_BYTES = 5 * 1024 * 1024


@router.post("/media", status_code=201)
async def upload_media(
    request: Request, file: UploadFile = File(...), user=Depends(get_current_user)
):
    ext = ALLOWED.get(file.content_type or "")
    if ext is None:
        raise HTTPException(415, "Only JPEG, PNG, WebP or GIF images are allowed")
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Image too large (max 5 MB)")
    name = uuid.uuid4().hex + ext
    (UPLOAD_DIR / name).write_bytes(data)
    base = str(request.base_url).rstrip("/")
    return {"url": f"{base}/media/{name}"}
