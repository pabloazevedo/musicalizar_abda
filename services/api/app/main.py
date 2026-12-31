from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.config import get_settings
from app.core.errors import http_exception_handler, validation_exception_handler
from app.core.version import get_version, version_payload
from app.routers import (
    accountability,
    assessments,
    auth,
    calendar,
    class_groups,
    notices,
    public,
    settings as settings_router,
    students,
    teachers,
    users,
)

settings = get_settings()
_docs = {} if not settings.is_production else {"docs_url": None, "redoc_url": None, "openapi_url": None}
app = FastAPI(title="Musicalizar - Abda API", version=get_version(), **_docs)
app.add_exception_handler(StarletteHTTPException, http_exception_handler)
app.add_exception_handler(RequestValidationError, validation_exception_handler)

PREFIX = "/api/v1"
app.include_router(auth.router, prefix=PREFIX)
app.include_router(teachers.router, prefix=PREFIX)
app.include_router(users.router, prefix=PREFIX)
app.include_router(students.router, prefix=PREFIX)
app.include_router(class_groups.router, prefix=PREFIX)
app.include_router(assessments.router, prefix=PREFIX)
app.include_router(notices.router, prefix=PREFIX)
app.include_router(accountability.router, prefix=PREFIX)
app.include_router(calendar.router, prefix=PREFIX)
app.include_router(public.router, prefix=PREFIX)
app.include_router(settings_router.router, prefix=PREFIX)


@app.get("/health")
def health():
    return {"status": "ok", "version": get_version()}


@app.get("/version")
def version():
    return {"data": version_payload()}


@app.get(f"{PREFIX}/version")
def api_version():
    return {"data": version_payload()}
