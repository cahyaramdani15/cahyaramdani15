from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import uuid
import hashlib
import httpx
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime, timezone, timedelta

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="NetCore ISP Management System")

# Logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ==================== MODELS ====================

class UserLogin(BaseModel):
    email: str
    password: str

class UserCreate(BaseModel):
    email: str
    password: str
    name: str
    role: str = "pelanggan"
    branch_id: Optional[str] = None
    phone: Optional[str] = None

class UserUpdate(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = None
    branch_id: Optional[str] = None
    phone: Optional[str] = None
    is_active: Optional[bool] = None

class BranchCreate(BaseModel):
    name: str
    address: str
    phone: Optional[str] = None

class RouterCreate(BaseModel):
    name: str
    ip_address: str
    username: str
    password: str
    port: int = 8728
    connection_type: str = "api"
    branch_id: str
    description: Optional[str] = None

class RouterUpdate(BaseModel):
    name: Optional[str] = None
    ip_address: Optional[str] = None
    username: Optional[str] = None
    password: Optional[str] = None
    port: Optional[int] = None
    connection_type: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None

class OLTCreate(BaseModel):
    name: str
    ip_address: str
    type: str = "GPON"
    connection_type: str = "ssh"
    username: Optional[str] = None
    password: Optional[str] = None
    community: Optional[str] = None
    branch_id: str
    total_ports: int = 8
    description: Optional[str] = None

class ONUCreate(BaseModel):
    olt_id: str
    serial_number: str
    customer_id: Optional[str] = None
    port: int = 1
    onu_index: int = 1
    description: Optional[str] = None

class CustomerCreate(BaseModel):
    name: str
    address: str
    phone: str
    email: Optional[str] = None
    package_name: str
    package_price: float
    router_id: Optional[str] = None
    olt_id: Optional[str] = None
    onu_id: Optional[str] = None
    pppoe_username: Optional[str] = None
    due_date: int = 20
    branch_id: str
    notes: Optional[str] = None
    connection_type: str = "ftth"
    ap_name: Optional[str] = None

class CustomerUpdate(BaseModel):
    name: Optional[str] = None
    address: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    package_name: Optional[str] = None
    package_price: Optional[float] = None
    router_id: Optional[str] = None
    olt_id: Optional[str] = None
    onu_id: Optional[str] = None
    pppoe_username: Optional[str] = None
    status: Optional[str] = None
    due_date: Optional[int] = None
    notes: Optional[str] = None
    connection_type: Optional[str] = None
    ap_name: Optional[str] = None

class PPPoECreate(BaseModel):
    customer_id: str
    router_id: str
    username: str
    password: str
    profile: str = "default"
    service: str = "pppoe"
    connection_type: str = "ftth"  # ftth (ONU) or wireless (AP)
    onu_id: Optional[str] = None
    ap_name: Optional[str] = None
    ip_address: Optional[str] = None
    mac_address: Optional[str] = None

class PPPoEProfileCreate(BaseModel):
    name: str
    rate_limit: str
    local_address: str = "10.10.10.1"
    remote_address: str = "pppoe-pool"
    dns_server: str = "8.8.8.8,8.8.4.4"
    router_id: Optional[str] = None
    description: Optional[str] = None

class InternetPackageCreate(BaseModel):
    name: str
    speed_down: str
    speed_up: str
    price: float
    description: Optional[str] = None
    features: Optional[list] = []
    is_active: bool = True
    branch_id: Optional[str] = None

class CoverageAreaCreate(BaseModel):
    province: str = "Jawa Barat"
    district: str
    village: str
    branch_id: str
    status: str = "active"
    description: Optional[str] = None

class PublicRegistrationCreate(BaseModel):
    name: str
    phone: str
    email: Optional[str] = None
    address: str
    district: str
    village: str
    package_id: str
    connection_type: str = "ftth"
    notes: Optional[str] = None

class InvoiceCreate(BaseModel):
    customer_id: str
    amount: float
    period: str
    description: Optional[str] = None
    due_date: Optional[str] = None

class PaymentCreate(BaseModel):
    invoice_id: str
    customer_id: str
    amount: float
    method: str = "cash"
    notes: Optional[str] = None
    proof_url: Optional[str] = None

class TicketCreate(BaseModel):
    subject: str
    message: str
    priority: str = "medium"

class NotificationCreate(BaseModel):
    user_id: str
    title: str
    message: str
    type: str = "info"

# ==================== AUTH HELPERS ====================

import jwt as pyjwt
from passlib.context import CryptContext

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
JWT_SECRET = os.environ.get("JWT_SECRET", "netcore-isp-secret-key-2024")
JWT_ALGORITHM = "HS256"

def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)

def create_jwt(user_id: str, role: str, email: str) -> str:
    payload = {
        "user_id": user_id,
        "role": role,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(days=7)
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(request: Request):
    # Check cookie first
    session_token = request.cookies.get("session_token")
    if session_token:
        session = await db.user_sessions.find_one({"session_token": session_token}, {"_id": 0})
        if session:
            expires_at = session.get("expires_at")
            if isinstance(expires_at, str):
                expires_at = datetime.fromisoformat(expires_at)
            if expires_at and expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=timezone.utc)
            if expires_at and expires_at > datetime.now(timezone.utc):
                user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
                if user:
                    return user
    # Check Authorization header
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header.split(" ")[1]
        # Check if it's a session token
        session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
        if session:
            expires_at = session.get("expires_at")
            if isinstance(expires_at, str):
                expires_at = datetime.fromisoformat(expires_at)
            if expires_at and expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=timezone.utc)
            if expires_at and expires_at > datetime.now(timezone.utc):
                user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
                if user:
                    return user
        # Try JWT
        try:
            payload = pyjwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
            user = await db.users.find_one({"user_id": payload["user_id"]}, {"_id": 0})
            if user:
                return user
        except Exception:
            pass
    raise HTTPException(status_code=401, detail="Not authenticated")

async def require_role(request: Request, roles: list):
    user = await get_current_user(request)
    if user["role"] not in roles:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    return user

async def log_activity(user_id: str, action: str, details: str = "", entity_type: str = "", entity_id: str = ""):
    await db.activity_logs.insert_one({
        "log_id": f"log_{uuid.uuid4().hex[:12]}",
        "user_id": user_id,
        "action": action,
        "details": details,
        "entity_type": entity_type,
        "entity_id": entity_id,
        "timestamp": datetime.now(timezone.utc).isoformat()
    })

# ==================== ROUTERS ====================

auth_router = APIRouter(prefix="/api/auth", tags=["auth"])
users_router = APIRouter(prefix="/api/users", tags=["users"])
branches_router = APIRouter(prefix="/api/branches", tags=["branches"])
routers_router = APIRouter(prefix="/api/routers", tags=["routers"])
olts_router = APIRouter(prefix="/api/olts", tags=["olts"])
onus_router = APIRouter(prefix="/api/onus", tags=["onus"])
customers_router = APIRouter(prefix="/api/customers", tags=["customers"])
pppoe_router = APIRouter(prefix="/api/pppoe", tags=["pppoe"])
pppoe_profiles_router = APIRouter(prefix="/api/pppoe-profiles", tags=["pppoe-profiles"])
packages_router = APIRouter(prefix="/api/packages", tags=["packages"])
coverage_router = APIRouter(prefix="/api/coverage", tags=["coverage"])
public_router = APIRouter(prefix="/api/public", tags=["public"])
invoices_router = APIRouter(prefix="/api/invoices", tags=["invoices"])
payments_router = APIRouter(prefix="/api/payments", tags=["payments"])
notifications_router = APIRouter(prefix="/api/notifications", tags=["notifications"])
dashboard_router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])
tickets_router = APIRouter(prefix="/api/tickets", tags=["tickets"])
logs_router = APIRouter(prefix="/api/activity-logs", tags=["logs"])

# ==================== AUTH ENDPOINTS ====================

@auth_router.post("/login")
async def login(data: UserLogin, response: Response):
    user = await db.users.find_one({"email": data.email}, {"_id": 0})
    if not user or not verify_password(data.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = create_jwt(user["user_id"], user["role"], user["email"])
    await log_activity(user["user_id"], "login", "User logged in")
    return {"token": token, "user": {k: v for k, v in user.items() if k != "password_hash"}}

@auth_router.post("/register")
async def register(data: UserCreate):
    existing = await db.users.find_one({"email": data.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    user_doc = {
        "user_id": user_id,
        "email": data.email,
        "password_hash": hash_password(data.password),
        "name": data.name,
        "role": data.role,
        "branch_id": data.branch_id,
        "phone": data.phone,
        "is_active": True,
        "picture": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(user_doc)
    token = create_jwt(user_id, data.role, data.email)
    safe_user = {k: v for k, v in user_doc.items() if k not in ("password_hash", "_id")}
    return {"token": token, "user": safe_user}

@auth_router.post("/session")
async def google_auth_session(request: Request, response: Response):
    body = await request.json()
    session_id = body.get("session_id")
    if not session_id:
        raise HTTPException(status_code=400, detail="session_id required")
    async with httpx.AsyncClient() as http_client:
        resp = await http_client.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": session_id}
        )
        if resp.status_code != 200:
            raise HTTPException(status_code=401, detail="Invalid session")
        data = resp.json()
    email = data["email"]
    name = data.get("name", "")
    picture = data.get("picture", "")
    session_token = data.get("session_token", f"sess_{uuid.uuid4().hex}")
    user = await db.users.find_one({"email": email}, {"_id": 0})
    if not user:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        user = {
            "user_id": user_id,
            "email": email,
            "name": name,
            "picture": picture,
            "role": "pelanggan",
            "branch_id": None,
            "phone": None,
            "is_active": True,
            "password_hash": "",
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await db.users.insert_one(user)
        user.pop("_id", None)
    else:
        user_id = user["user_id"]
        await db.users.update_one({"user_id": user_id}, {"$set": {"name": name, "picture": picture}})
    await db.user_sessions.insert_one({
        "session_token": session_token,
        "user_id": user.get("user_id", user_id),
        "expires_at": (datetime.now(timezone.utc) + timedelta(days=7)).isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    response.set_cookie(
        key="session_token", value=session_token,
        httponly=True, secure=True, samesite="none",
        path="/", max_age=7*24*3600
    )
    safe_user = {k: v for k, v in user.items() if k not in ("password_hash", "_id")}
    await log_activity(safe_user.get("user_id", user_id), "login", "Google OAuth login")
    return safe_user

@auth_router.get("/me")
async def get_me(request: Request):
    user = await get_current_user(request)
    return {k: v for k, v in user.items() if k != "password_hash"}

@auth_router.post("/logout")
async def logout(request: Request, response: Response):
    session_token = request.cookies.get("session_token")
    if session_token:
        await db.user_sessions.delete_one({"session_token": session_token})
    response.delete_cookie("session_token", path="/")
    return {"message": "Logged out"}

# ==================== USERS ENDPOINTS ====================

@users_router.get("")
async def list_users(request: Request):
    user = await require_role(request, ["super_admin", "admin_cabang"])
    query = {} if user["role"] == "super_admin" else {"branch_id": user.get("branch_id")}
    users = await db.users.find(query, {"_id": 0, "password_hash": 0}).to_list(1000)
    return users

@users_router.post("")
async def create_user(data: UserCreate, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    existing = await db.users.find_one({"email": data.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already exists")
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    doc = {
        "user_id": user_id, "email": data.email, "name": data.name,
        "password_hash": hash_password(data.password), "role": data.role,
        "branch_id": data.branch_id or admin.get("branch_id"),
        "phone": data.phone, "is_active": True, "picture": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(doc)
    await log_activity(admin["user_id"], "create_user", f"Created user {data.name}")
    return {k: v for k, v in doc.items() if k not in ("password_hash", "_id")}

@users_router.put("/{user_id}")
async def update_user(user_id: str, data: UserUpdate, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    update_data = {k: v for k, v in data.model_dump().items() if v is not None}
    if not update_data:
        raise HTTPException(status_code=400, detail="No data to update")
    update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.users.update_one({"user_id": user_id}, {"$set": update_data})
    await log_activity(admin["user_id"], "update_user", f"Updated user {user_id}")
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0, "password_hash": 0})
    return user

@users_router.delete("/{user_id}")
async def delete_user(user_id: str, request: Request):
    admin = await require_role(request, ["super_admin"])
    await db.users.delete_one({"user_id": user_id})
    await log_activity(admin["user_id"], "delete_user", f"Deleted user {user_id}")
    return {"message": "User deleted"}

# ==================== BRANCHES ENDPOINTS ====================

@branches_router.get("")
async def list_branches(request: Request):
    await get_current_user(request)
    branches = await db.branches.find({}, {"_id": 0}).to_list(100)
    return branches

@branches_router.post("")
async def create_branch(data: BranchCreate, request: Request):
    admin = await require_role(request, ["super_admin"])
    branch_id = f"branch_{uuid.uuid4().hex[:8]}"
    doc = {
        "branch_id": branch_id, "name": data.name,
        "address": data.address, "phone": data.phone,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.branches.insert_one(doc)
    await log_activity(admin["user_id"], "create_branch", f"Created branch {data.name}")
    return {k: v for k, v in doc.items() if k != "_id"}

@branches_router.put("/{branch_id}")
async def update_branch(branch_id: str, data: BranchCreate, request: Request):
    admin = await require_role(request, ["super_admin"])
    update = {"name": data.name, "address": data.address, "phone": data.phone, "updated_at": datetime.now(timezone.utc).isoformat()}
    await db.branches.update_one({"branch_id": branch_id}, {"$set": update})
    await log_activity(admin["user_id"], "update_branch", f"Updated branch {branch_id}")
    branch = await db.branches.find_one({"branch_id": branch_id}, {"_id": 0})
    return branch

@branches_router.delete("/{branch_id}")
async def delete_branch(branch_id: str, request: Request):
    admin = await require_role(request, ["super_admin"])
    await db.branches.delete_one({"branch_id": branch_id})
    await log_activity(admin["user_id"], "delete_branch", f"Deleted branch {branch_id}")
    return {"message": "Branch deleted"}

# ==================== ROUTERS ENDPOINTS ====================

@routers_router.get("")
async def list_routers(request: Request):
    user = await get_current_user(request)
    query = {} if user["role"] == "super_admin" else {"branch_id": user.get("branch_id")}
    routers = await db.routers.find(query, {"_id": 0}).to_list(100)
    return routers

@routers_router.post("")
async def create_router(data: RouterCreate, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    router_id = f"rtr_{uuid.uuid4().hex[:8]}"
    import random
    doc = {
        "router_id": router_id, "name": data.name, "ip_address": data.ip_address,
        "username": data.username, "password": data.password, "port": data.port,
        "connection_type": data.connection_type, "branch_id": data.branch_id,
        "description": data.description, "status": "online",
        "cpu_load": random.randint(5, 45), "memory_usage": random.randint(20, 70),
        "uptime": f"{random.randint(1, 90)}d {random.randint(0, 23)}h",
        "total_pppoe": random.randint(10, 200),
        "active_pppoe": random.randint(5, 150),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.routers.insert_one(doc)
    await log_activity(admin["user_id"], "create_router", f"Added router {data.name}", "router", router_id)
    return {k: v for k, v in doc.items() if k != "_id"}

@routers_router.get("/{router_id}")
async def get_router(router_id: str, request: Request):
    await get_current_user(request)
    router = await db.routers.find_one({"router_id": router_id}, {"_id": 0})
    if not router:
        raise HTTPException(status_code=404, detail="Router not found")
    return router

@routers_router.put("/{router_id}")
async def update_router(router_id: str, data: RouterUpdate, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    update_data = {k: v for k, v in data.model_dump().items() if v is not None}
    update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.routers.update_one({"router_id": router_id}, {"$set": update_data})
    await log_activity(admin["user_id"], "update_router", f"Updated router {router_id}", "router", router_id)
    return await db.routers.find_one({"router_id": router_id}, {"_id": 0})

@routers_router.delete("/{router_id}")
async def delete_router(router_id: str, request: Request):
    admin = await require_role(request, ["super_admin"])
    await db.routers.delete_one({"router_id": router_id})
    await log_activity(admin["user_id"], "delete_router", f"Deleted router {router_id}", "router", router_id)
    return {"message": "Router deleted"}

@routers_router.get("/{router_id}/monitoring")
async def router_monitoring(router_id: str, request: Request):
    await get_current_user(request)
    import random
    # Mock monitoring data
    return {
        "router_id": router_id,
        "cpu_load": random.randint(5, 60),
        "memory_usage": random.randint(20, 80),
        "disk_usage": random.randint(10, 50),
        "uptime": f"{random.randint(1, 90)}d {random.randint(0, 23)}h {random.randint(0, 59)}m",
        "rx_speed": f"{random.uniform(10, 500):.1f} Mbps",
        "tx_speed": f"{random.uniform(5, 300):.1f} Mbps",
        "total_interfaces": random.randint(4, 12),
        "active_pppoe": random.randint(20, 200),
        "pppoe_secrets": random.randint(50, 300),
        "traffic_history": [{"time": f"{h}:00", "rx": random.uniform(10, 400), "tx": random.uniform(5, 250)} for h in range(24)],
        "active_users": [
            {"username": f"pppoe_{i}", "ip": f"10.0.{random.randint(1,254)}.{random.randint(1,254)}",
             "uptime": f"{random.randint(0,72)}h", "rx": f"{random.uniform(0.1, 50):.1f}M", "tx": f"{random.uniform(0.1, 30):.1f}M"}
            for i in range(min(10, random.randint(3, 15)))
        ]
    }

# ==================== OLT ENDPOINTS ====================

@olts_router.get("")
async def list_olts(request: Request):
    user = await get_current_user(request)
    query = {} if user["role"] == "super_admin" else {"branch_id": user.get("branch_id")}
    olts = await db.olts.find(query, {"_id": 0}).to_list(100)
    return olts

@olts_router.post("")
async def create_olt(data: OLTCreate, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    olt_id = f"olt_{uuid.uuid4().hex[:8]}"
    import random
    doc = {
        "olt_id": olt_id, "name": data.name, "ip_address": data.ip_address,
        "type": data.type, "connection_type": data.connection_type,
        "username": data.username, "password": data.password,
        "community": data.community, "branch_id": data.branch_id,
        "total_ports": data.total_ports, "description": data.description,
        "status": "online", "total_onus": random.randint(10, 100),
        "online_onus": random.randint(5, 80),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.olts.insert_one(doc)
    await log_activity(admin["user_id"], "create_olt", f"Added OLT {data.name}", "olt", olt_id)
    return {k: v for k, v in doc.items() if k != "_id"}

@olts_router.get("/{olt_id}")
async def get_olt(olt_id: str, request: Request):
    await get_current_user(request)
    olt = await db.olts.find_one({"olt_id": olt_id}, {"_id": 0})
    if not olt:
        raise HTTPException(status_code=404, detail="OLT not found")
    return olt

@olts_router.put("/{olt_id}")
async def update_olt(olt_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    body = await request.json()
    body["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.olts.update_one({"olt_id": olt_id}, {"$set": body})
    await log_activity(admin["user_id"], "update_olt", f"Updated OLT {olt_id}", "olt", olt_id)
    return await db.olts.find_one({"olt_id": olt_id}, {"_id": 0})

@olts_router.delete("/{olt_id}")
async def delete_olt(olt_id: str, request: Request):
    admin = await require_role(request, ["super_admin"])
    await db.olts.delete_one({"olt_id": olt_id})
    await log_activity(admin["user_id"], "delete_olt", f"Deleted OLT {olt_id}", "olt", olt_id)
    return {"message": "OLT deleted"}

@olts_router.get("/{olt_id}/onus")
async def list_olt_onus(olt_id: str, request: Request):
    await get_current_user(request)
    onus = await db.onus.find({"olt_id": olt_id}, {"_id": 0}).to_list(500)
    return onus

@olts_router.get("/{olt_id}/monitoring")
async def olt_monitoring(olt_id: str, request: Request):
    await get_current_user(request)
    import random
    return {
        "olt_id": olt_id,
        "temperature": f"{random.randint(35, 55)}°C",
        "uptime": f"{random.randint(1, 180)}d {random.randint(0, 23)}h",
        "total_onus": random.randint(20, 128),
        "online_onus": random.randint(10, 100),
        "offline_onus": random.randint(0, 20),
        "los_onus": random.randint(0, 5),
        "ports": [
            {"port": i+1, "onus": random.randint(0, 16), "online": random.randint(0, 16), "status": "active"}
            for i in range(8)
        ],
        "onu_list": [
            {"serial": f"ZTEG{uuid.uuid4().hex[:8].upper()}", "port": random.randint(1, 8),
             "index": i+1, "status": random.choice(["online", "online", "online", "offline", "los"]),
             "rx_power": f"{random.uniform(-28, -15):.2f} dBm", "tx_power": f"{random.uniform(-5, 3):.2f} dBm",
             "description": f"ONU-{i+1}"}
            for i in range(random.randint(5, 20))
        ]
    }

# ==================== ONU ENDPOINTS (ENHANCED) ====================

@onus_router.get("")
async def list_onus(request: Request, olt_id: Optional[str] = None, status: Optional[str] = None, search: Optional[str] = None):
    await get_current_user(request)
    query = {}
    if olt_id:
        query["olt_id"] = olt_id
    if status:
        query["status"] = status
    onus = await db.onus.find(query, {"_id": 0}).to_list(5000)
    # Enrich with customer data
    for onu in onus:
        if onu.get("customer_id"):
            cust = await db.customers.find_one({"customer_id": onu["customer_id"]}, {"_id": 0, "name": 1, "phone": 1, "package_name": 1, "status": 1, "pppoe_username": 1})
            onu["customer"] = cust or {}
    if search:
        onus = [o for o in onus if search.lower() in o.get("serial_number", "").lower() or search.lower() in o.get("customer", {}).get("name", "").lower()]
    return onus

@onus_router.post("")
async def create_onu(data: ONUCreate, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang", "teknisi"])
    onu_id = f"onu_{uuid.uuid4().hex[:8]}"
    import random
    doc = {
        "onu_id": onu_id, "olt_id": data.olt_id, "serial_number": data.serial_number,
        "customer_id": data.customer_id, "port": data.port, "onu_index": data.onu_index,
        "description": data.description, "status": "online",
        "rx_power": f"{random.uniform(-28, -15):.2f} dBm",
        "tx_power": f"{random.uniform(-5, 3):.2f} dBm",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.onus.insert_one(doc)
    # Update customer's onu_id if linked
    if data.customer_id:
        await db.customers.update_one({"customer_id": data.customer_id}, {"$set": {"onu_id": onu_id, "connection_type": "ftth"}})
    await log_activity(admin["user_id"], "create_onu", f"Added ONU {data.serial_number}", "onu", onu_id)
    return {k: v for k, v in doc.items() if k != "_id"}

@onus_router.get("/{onu_id}")
async def get_onu(onu_id: str, request: Request):
    await get_current_user(request)
    onu = await db.onus.find_one({"onu_id": onu_id}, {"_id": 0})
    if not onu:
        raise HTTPException(status_code=404, detail="ONU not found")
    if onu.get("customer_id"):
        cust = await db.customers.find_one({"customer_id": onu["customer_id"]}, {"_id": 0})
        onu["customer"] = cust or {}
    return onu

@onus_router.put("/{onu_id}")
async def update_onu(onu_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang", "teknisi"])
    body = await request.json()
    body["updated_at"] = datetime.now(timezone.utc).isoformat()
    # If customer_id changed, update customer's onu_id
    if "customer_id" in body:
        old = await db.onus.find_one({"onu_id": onu_id}, {"_id": 0})
        if old and old.get("customer_id") and old["customer_id"] != body.get("customer_id"):
            await db.customers.update_one({"customer_id": old["customer_id"]}, {"$set": {"onu_id": None}})
        if body["customer_id"]:
            await db.customers.update_one({"customer_id": body["customer_id"]}, {"$set": {"onu_id": onu_id, "connection_type": "ftth"}})
    await db.onus.update_one({"onu_id": onu_id}, {"$set": body})
    await log_activity(admin["user_id"], "update_onu", f"Updated ONU {onu_id}", "onu", onu_id)
    return await db.onus.find_one({"onu_id": onu_id}, {"_id": 0})

@onus_router.delete("/{onu_id}")
async def delete_onu(onu_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    onu = await db.onus.find_one({"onu_id": onu_id}, {"_id": 0})
    if onu and onu.get("customer_id"):
        await db.customers.update_one({"customer_id": onu["customer_id"]}, {"$set": {"onu_id": None}})
    await db.onus.delete_one({"onu_id": onu_id})
    return {"message": "ONU deleted"}

@onus_router.post("/{onu_id}/reboot")
async def reboot_onu(onu_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang", "teknisi"])
    onu = await db.onus.find_one({"onu_id": onu_id}, {"_id": 0})
    if not onu:
        raise HTTPException(status_code=404, detail="ONU not found")
    await log_activity(admin["user_id"], "reboot_onu", f"Rebooted ONU {onu.get('serial_number')}", "onu", onu_id)
    return {"message": f"ONU {onu.get('serial_number')} sedang di-reboot"}

@onus_router.post("/{onu_id}/enable")
async def enable_onu(onu_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    onu = await db.onus.find_one({"onu_id": onu_id}, {"_id": 0})
    if not onu:
        raise HTTPException(status_code=404, detail="ONU not found")
    import random
    await db.onus.update_one({"onu_id": onu_id}, {"$set": {"status": "online", "rx_power": f"{random.uniform(-28, -15):.2f} dBm", "updated_at": datetime.now(timezone.utc).isoformat()}})
    await log_activity(admin["user_id"], "enable_onu", f"Enabled ONU {onu.get('serial_number')}", "onu", onu_id)
    return {"message": f"ONU {onu.get('serial_number')} enabled"}

@onus_router.post("/{onu_id}/disable")
async def disable_onu(onu_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    onu = await db.onus.find_one({"onu_id": onu_id}, {"_id": 0})
    if not onu:
        raise HTTPException(status_code=404, detail="ONU not found")
    await db.onus.update_one({"onu_id": onu_id}, {"$set": {"status": "offline", "updated_at": datetime.now(timezone.utc).isoformat()}})
    await log_activity(admin["user_id"], "disable_onu", f"Disabled ONU {onu.get('serial_number')}", "onu", onu_id)
    return {"message": f"ONU {onu.get('serial_number')} disabled"}

# ==================== CUSTOMERS ENDPOINTS ====================

@customers_router.get("")
async def list_customers(request: Request, status: Optional[str] = None, search: Optional[str] = None, branch_id: Optional[str] = None):
    user = await get_current_user(request)
    query = {}
    if user["role"] not in ["super_admin"]:
        if user.get("branch_id"):
            query["branch_id"] = user["branch_id"]
    if branch_id:
        query["branch_id"] = branch_id
    if status:
        query["status"] = status
    if search:
        query["$or"] = [
            {"name": {"$regex": search, "$options": "i"}},
            {"customer_id": {"$regex": search, "$options": "i"}},
            {"phone": {"$regex": search, "$options": "i"}},
        ]
    customers = await db.customers.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return customers

@customers_router.post("")
async def create_customer(data: CustomerCreate, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    count = await db.customers.count_documents({})
    customer_id = f"CUST-{count+1:05d}"
    doc = {
        "customer_id": customer_id, "name": data.name, "address": data.address,
        "phone": data.phone, "email": data.email,
        "package_name": data.package_name, "package_price": data.package_price,
        "router_id": data.router_id, "olt_id": data.olt_id, "onu_id": data.onu_id,
        "pppoe_username": data.pppoe_username,
        "status": "active", "due_date": data.due_date,
        "branch_id": data.branch_id, "notes": data.notes,
        "connection_type": data.connection_type,
        "ap_name": data.ap_name,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.customers.insert_one(doc)
    await log_activity(admin["user_id"], "create_customer", f"Added customer {data.name}", "customer", customer_id)
    return {k: v for k, v in doc.items() if k != "_id"}

@customers_router.get("/{customer_id}")
async def get_customer(customer_id: str, request: Request):
    await get_current_user(request)
    customer = await db.customers.find_one({"customer_id": customer_id}, {"_id": 0})
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    return customer

@customers_router.put("/{customer_id}")
async def update_customer(customer_id: str, data: CustomerUpdate, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    update_data = {k: v for k, v in data.model_dump().items() if v is not None}
    update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.customers.update_one({"customer_id": customer_id}, {"$set": update_data})
    await log_activity(admin["user_id"], "update_customer", f"Updated customer {customer_id}", "customer", customer_id)
    return await db.customers.find_one({"customer_id": customer_id}, {"_id": 0})

@customers_router.delete("/{customer_id}")
async def delete_customer(customer_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    await db.customers.delete_one({"customer_id": customer_id})
    await log_activity(admin["user_id"], "delete_customer", f"Deleted customer {customer_id}", "customer", customer_id)
    return {"message": "Customer deleted"}

# ==================== PPPOE ENDPOINTS (ENHANCED) ====================

@pppoe_router.get("")
async def list_pppoe(request: Request, router_id: Optional[str] = None, status: Optional[str] = None, search: Optional[str] = None):
    user = await get_current_user(request)
    query = {}
    if router_id:
        query["router_id"] = router_id
    if status:
        query["status"] = status
    accounts = await db.pppoe_accounts.find(query, {"_id": 0}).sort("created_at", -1).to_list(5000)
    # Enrich with customer data
    for acc in accounts:
        if acc.get("customer_id"):
            cust = await db.customers.find_one({"customer_id": acc["customer_id"]}, {"_id": 0, "name": 1, "phone": 1, "address": 1, "package_name": 1, "status": 1, "connection_type": 1})
            acc["customer"] = cust or {}
    if search:
        accounts = [a for a in accounts if search.lower() in a.get("username", "").lower() or search.lower() in a.get("customer", {}).get("name", "").lower()]
    return accounts

@pppoe_router.get("/active")
async def list_active_pppoe(request: Request, router_id: Optional[str] = None):
    """List currently active PPPoE sessions (mock data enriched from DB)"""
    await get_current_user(request)
    import random
    query = {"status": "active"}
    if router_id:
        query["router_id"] = router_id
    accounts = await db.pppoe_accounts.find(query, {"_id": 0}).to_list(5000)
    active_sessions = []
    for acc in accounts:
        if random.random() > 0.3:  # ~70% are currently online
            cust = await db.customers.find_one({"customer_id": acc.get("customer_id")}, {"_id": 0, "name": 1, "package_name": 1, "connection_type": 1})
            active_sessions.append({
                "pppoe_id": acc["pppoe_id"],
                "username": acc["username"],
                "customer_id": acc.get("customer_id"),
                "customer_name": cust.get("name", "") if cust else "",
                "package": cust.get("package_name", "") if cust else "",
                "connection_type": acc.get("connection_type", cust.get("connection_type", "ftth") if cust else "ftth"),
                "router_id": acc["router_id"],
                "ip_address": f"10.{random.randint(0,3)}.{random.randint(1,254)}.{random.randint(1,254)}",
                "mac_address": ":".join([f"{random.randint(0,255):02x}" for _ in range(6)]),
                "uptime": f"{random.randint(0,168)}h {random.randint(0,59)}m",
                "rx_rate": f"{random.uniform(0.1, 80):.1f} Mbps",
                "tx_rate": f"{random.uniform(0.1, 40):.1f} Mbps",
                "rx_bytes": f"{random.uniform(0.1, 50):.1f} GB",
                "tx_bytes": f"{random.uniform(0.01, 20):.1f} GB",
                "caller_id": ":".join([f"{random.randint(0,255):02x}" for _ in range(6)]),
                "login_time": (datetime.now(timezone.utc) - timedelta(hours=random.randint(0, 168))).isoformat(),
            })
    return active_sessions

@pppoe_router.post("")
async def create_pppoe(data: PPPoECreate, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    # Check username uniqueness
    existing = await db.pppoe_accounts.find_one({"username": data.username})
    if existing:
        raise HTTPException(status_code=400, detail="PPPoE username sudah digunakan")
    pppoe_id = f"pppoe_{uuid.uuid4().hex[:8]}"
    doc = {
        "pppoe_id": pppoe_id, "customer_id": data.customer_id,
        "router_id": data.router_id, "username": data.username,
        "password": data.password, "profile": data.profile,
        "service": data.service, "status": "active",
        "connection_type": data.connection_type,
        "onu_id": data.onu_id, "ap_name": data.ap_name,
        "ip_address": data.ip_address, "mac_address": data.mac_address,
        "last_login": None, "last_logout": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.pppoe_accounts.insert_one(doc)
    # Also update customer's pppoe_username
    if data.customer_id:
        await db.customers.update_one({"customer_id": data.customer_id}, {"$set": {"pppoe_username": data.username, "connection_type": data.connection_type}})
    await log_activity(admin["user_id"], "create_pppoe", f"Created PPPoE {data.username}", "pppoe", pppoe_id)
    return {k: v for k, v in doc.items() if k != "_id"}

@pppoe_router.put("/{pppoe_id}")
async def update_pppoe(pppoe_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    body = await request.json()
    body["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.pppoe_accounts.update_one({"pppoe_id": pppoe_id}, {"$set": body})
    await log_activity(admin["user_id"], "update_pppoe", f"Updated PPPoE {pppoe_id}", "pppoe", pppoe_id)
    return await db.pppoe_accounts.find_one({"pppoe_id": pppoe_id}, {"_id": 0})

@pppoe_router.delete("/{pppoe_id}")
async def delete_pppoe(pppoe_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    acc = await db.pppoe_accounts.find_one({"pppoe_id": pppoe_id}, {"_id": 0})
    await db.pppoe_accounts.delete_one({"pppoe_id": pppoe_id})
    if acc and acc.get("customer_id"):
        await db.customers.update_one({"customer_id": acc["customer_id"]}, {"$set": {"pppoe_username": None}})
    await log_activity(admin["user_id"], "delete_pppoe", f"Deleted PPPoE {pppoe_id}", "pppoe", pppoe_id)
    return {"message": "PPPoE deleted"}

@pppoe_router.post("/{pppoe_id}/disconnect")
async def disconnect_pppoe(pppoe_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang", "teknisi"])
    acc = await db.pppoe_accounts.find_one({"pppoe_id": pppoe_id}, {"_id": 0})
    if not acc:
        raise HTTPException(status_code=404, detail="PPPoE not found")
    # Mock disconnect - in real system would call MikroTik API
    await db.pppoe_accounts.update_one({"pppoe_id": pppoe_id}, {"$set": {"last_logout": datetime.now(timezone.utc).isoformat()}})
    await log_activity(admin["user_id"], "disconnect_pppoe", f"Disconnected PPPoE {acc.get('username')}", "pppoe", pppoe_id)
    return {"message": f"PPPoE {acc.get('username')} disconnected successfully"}

@pppoe_router.post("/{pppoe_id}/enable")
async def enable_pppoe(pppoe_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    acc = await db.pppoe_accounts.find_one({"pppoe_id": pppoe_id}, {"_id": 0})
    if not acc:
        raise HTTPException(status_code=404, detail="PPPoE not found")
    await db.pppoe_accounts.update_one({"pppoe_id": pppoe_id}, {"$set": {"status": "active", "updated_at": datetime.now(timezone.utc).isoformat()}})
    if acc.get("customer_id"):
        await db.customers.update_one({"customer_id": acc["customer_id"]}, {"$set": {"status": "active"}})
    await log_activity(admin["user_id"], "enable_pppoe", f"Enabled PPPoE {acc.get('username')}", "pppoe", pppoe_id)
    return {"message": f"PPPoE {acc.get('username')} enabled"}

@pppoe_router.post("/{pppoe_id}/disable")
async def disable_pppoe(pppoe_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    acc = await db.pppoe_accounts.find_one({"pppoe_id": pppoe_id}, {"_id": 0})
    if not acc:
        raise HTTPException(status_code=404, detail="PPPoE not found")
    await db.pppoe_accounts.update_one({"pppoe_id": pppoe_id}, {"$set": {"status": "disabled", "updated_at": datetime.now(timezone.utc).isoformat()}})
    await log_activity(admin["user_id"], "disable_pppoe", f"Disabled PPPoE {acc.get('username')}", "pppoe", pppoe_id)
    return {"message": f"PPPoE {acc.get('username')} disabled"}

@pppoe_router.post("/{pppoe_id}/change-profile")
async def change_pppoe_profile(pppoe_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    body = await request.json()
    new_profile = body.get("profile")
    if not new_profile:
        raise HTTPException(status_code=400, detail="profile required")
    acc = await db.pppoe_accounts.find_one({"pppoe_id": pppoe_id}, {"_id": 0})
    if not acc:
        raise HTTPException(status_code=404, detail="PPPoE not found")
    old_profile = acc.get("profile", "")
    await db.pppoe_accounts.update_one({"pppoe_id": pppoe_id}, {"$set": {"profile": new_profile, "updated_at": datetime.now(timezone.utc).isoformat()}})
    await log_activity(admin["user_id"], "change_profile", f"Changed PPPoE {acc.get('username')} profile from {old_profile} to {new_profile}", "pppoe", pppoe_id)
    return {"message": f"Profile changed to {new_profile}"}

# ==================== PPPOE PROFILES ENDPOINTS ====================

@pppoe_profiles_router.get("")
async def list_pppoe_profiles(request: Request):
    await get_current_user(request)
    profiles = await db.pppoe_profiles.find({}, {"_id": 0}).to_list(100)
    return profiles

@pppoe_profiles_router.post("")
async def create_pppoe_profile(data: PPPoEProfileCreate, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    profile_id = f"prof_{uuid.uuid4().hex[:8]}"
    doc = {
        "profile_id": profile_id, "name": data.name, "rate_limit": data.rate_limit,
        "local_address": data.local_address, "remote_address": data.remote_address,
        "dns_server": data.dns_server, "router_id": data.router_id,
        "description": data.description,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.pppoe_profiles.insert_one(doc)
    await log_activity(admin["user_id"], "create_profile", f"Created PPPoE profile {data.name}", "profile", profile_id)
    return {k: v for k, v in doc.items() if k != "_id"}

@pppoe_profiles_router.put("/{profile_id}")
async def update_pppoe_profile(profile_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    body = await request.json()
    body["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.pppoe_profiles.update_one({"profile_id": profile_id}, {"$set": body})
    await log_activity(admin["user_id"], "update_profile", f"Updated profile {profile_id}", "profile", profile_id)
    return await db.pppoe_profiles.find_one({"profile_id": profile_id}, {"_id": 0})

@pppoe_profiles_router.delete("/{profile_id}")
async def delete_pppoe_profile(profile_id: str, request: Request):
    admin = await require_role(request, ["super_admin"])
    await db.pppoe_profiles.delete_one({"profile_id": profile_id})
    await log_activity(admin["user_id"], "delete_profile", f"Deleted profile {profile_id}")
    return {"message": "Profile deleted"}

# ==================== INTERNET PACKAGES ENDPOINTS ====================

@packages_router.get("")
async def list_packages(request: Request):
    await get_current_user(request)
    packages = await db.internet_packages.find({}, {"_id": 0}).sort("price", 1).to_list(100)
    return packages

@packages_router.post("")
async def create_package(data: InternetPackageCreate, request: Request):
    admin = await require_role(request, ["super_admin"])
    pkg_id = f"pkg_{uuid.uuid4().hex[:8]}"
    doc = {
        "package_id": pkg_id, "name": data.name,
        "speed_down": data.speed_down, "speed_up": data.speed_up,
        "price": data.price, "description": data.description,
        "features": data.features or [], "is_active": data.is_active,
        "branch_id": data.branch_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.internet_packages.insert_one(doc)
    await log_activity(admin["user_id"], "create_package", f"Created package {data.name}", "package", pkg_id)
    return {k: v for k, v in doc.items() if k != "_id"}

@packages_router.put("/{package_id}")
async def update_package(package_id: str, request: Request):
    admin = await require_role(request, ["super_admin"])
    body = await request.json()
    body["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.internet_packages.update_one({"package_id": package_id}, {"$set": body})
    await log_activity(admin["user_id"], "update_package", f"Updated package {package_id}", "package", package_id)
    return await db.internet_packages.find_one({"package_id": package_id}, {"_id": 0})

@packages_router.delete("/{package_id}")
async def delete_package(package_id: str, request: Request):
    admin = await require_role(request, ["super_admin"])
    await db.internet_packages.delete_one({"package_id": package_id})
    return {"message": "Package deleted"}

# ==================== COVERAGE AREA ENDPOINTS ====================

@coverage_router.get("")
async def list_coverage(request: Request):
    await get_current_user(request)
    areas = await db.coverage_areas.find({}, {"_id": 0}).sort("district", 1).to_list(500)
    return areas

@coverage_router.post("")
async def create_coverage(data: CoverageAreaCreate, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    area_id = f"area_{uuid.uuid4().hex[:8]}"
    doc = {
        "area_id": area_id, "province": data.province,
        "district": data.district, "village": data.village,
        "branch_id": data.branch_id, "status": data.status,
        "description": data.description,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.coverage_areas.insert_one(doc)
    await log_activity(admin["user_id"], "create_coverage", f"Added coverage {data.district}/{data.village}", "coverage", area_id)
    return {k: v for k, v in doc.items() if k != "_id"}

@coverage_router.put("/{area_id}")
async def update_coverage(area_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    body = await request.json()
    body["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.coverage_areas.update_one({"area_id": area_id}, {"$set": body})
    return await db.coverage_areas.find_one({"area_id": area_id}, {"_id": 0})

@coverage_router.delete("/{area_id}")
async def delete_coverage(area_id: str, request: Request):
    admin = await require_role(request, ["super_admin"])
    await db.coverage_areas.delete_one({"area_id": area_id})
    return {"message": "Coverage area deleted"}

# ==================== PUBLIC ENDPOINTS (NO AUTH) ====================

@public_router.get("/packages")
async def public_list_packages():
    packages = await db.internet_packages.find({"is_active": True}, {"_id": 0}).sort("price", 1).to_list(100)
    return packages

@public_router.get("/coverage-areas")
async def public_list_coverage():
    areas = await db.coverage_areas.find({"status": "active"}, {"_id": 0}).sort("district", 1).to_list(500)
    return areas

@public_router.post("/check-coverage")
async def public_check_coverage(request: Request):
    body = await request.json()
    district = body.get("district", "")
    village = body.get("village", "")
    query = {"status": "active"}
    if district:
        query["district"] = {"$regex": district, "$options": "i"}
    if village:
        query["village"] = {"$regex": village, "$options": "i"}
    areas = await db.coverage_areas.find(query, {"_id": 0}).to_list(100)
    if areas:
        packages = await db.internet_packages.find({"is_active": True}, {"_id": 0}).sort("price", 1).to_list(100)
        return {"covered": True, "areas": areas, "packages": packages}
    return {"covered": False, "areas": [], "packages": []}

@public_router.post("/register")
async def public_register(data: PublicRegistrationCreate):
    reg_id = f"REG-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
    # Check coverage
    area = await db.coverage_areas.find_one({"district": {"$regex": data.district, "$options": "i"}, "village": {"$regex": data.village, "$options": "i"}, "status": "active"}, {"_id": 0})
    pkg = await db.internet_packages.find_one({"package_id": data.package_id}, {"_id": 0})
    doc = {
        "registration_id": reg_id, "name": data.name, "phone": data.phone,
        "email": data.email, "address": data.address,
        "district": data.district, "village": data.village,
        "package_id": data.package_id,
        "package_name": pkg.get("name") if pkg else "",
        "package_price": pkg.get("price") if pkg else 0,
        "connection_type": data.connection_type,
        "notes": data.notes,
        "coverage_status": "covered" if area else "not_covered",
        "branch_id": area.get("branch_id") if area else None,
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.registrations.insert_one(doc)
    # Create notification for admin
    await db.notifications.insert_one({
        "notification_id": f"notif_{uuid.uuid4().hex[:8]}",
        "user_id": "all", "title": "Pendaftaran Baru",
        "message": f"Pendaftaran baru dari {data.name} ({data.district}/{data.village}) - {pkg.get('name') if pkg else 'Unknown'}",
        "type": "registration", "read": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    return {"registration_id": reg_id, "status": "pending", "covered": bool(area), "message": "Pendaftaran berhasil! Tim kami akan menghubungi Anda dalam 1x24 jam."}

@public_router.get("/registrations")
async def list_registrations(request: Request, status: Optional[str] = None):
    """Admin view registrations"""
    await require_role(request, ["super_admin", "admin_cabang"])
    query = {}
    if status:
        query["status"] = status
    regs = await db.registrations.find(query, {"_id": 0}).sort("created_at", -1).to_list(500)
    return regs

@public_router.put("/registrations/{reg_id}")
async def update_registration(reg_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    body = await request.json()
    body["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.registrations.update_one({"registration_id": reg_id}, {"$set": body})
    await log_activity(admin["user_id"], "update_registration", f"Updated registration {reg_id}", "registration", reg_id)
    return await db.registrations.find_one({"registration_id": reg_id}, {"_id": 0})

# ==================== INVOICES ENDPOINTS ====================

@invoices_router.get("")
async def list_invoices(request: Request, status: Optional[str] = None, customer_id: Optional[str] = None):
    user = await get_current_user(request)
    query = {}
    if user["role"] == "pelanggan":
        # Find customer linked to this user
        customer = await db.customers.find_one({"email": user["email"]}, {"_id": 0})
        if customer:
            query["customer_id"] = customer["customer_id"]
        else:
            return []
    if customer_id:
        query["customer_id"] = customer_id
    if status:
        query["status"] = status
    invoices = await db.invoices.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return invoices

@invoices_router.post("")
async def create_invoice(data: InvoiceCreate, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    invoice_id = f"INV-{datetime.now(timezone.utc).strftime('%Y%m')}-{uuid.uuid4().hex[:6].upper()}"
    customer = await db.customers.find_one({"customer_id": data.customer_id}, {"_id": 0})
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    due_str = data.due_date or (datetime.now(timezone.utc) + timedelta(days=customer.get("due_date", 20))).isoformat()
    doc = {
        "invoice_id": invoice_id, "customer_id": data.customer_id,
        "customer_name": customer["name"], "amount": data.amount,
        "period": data.period, "description": data.description or f"Tagihan {data.period}",
        "status": "unpaid", "due_date": due_str,
        "branch_id": customer.get("branch_id"),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.invoices.insert_one(doc)
    await log_activity(admin["user_id"], "create_invoice", f"Created invoice {invoice_id}", "invoice", invoice_id)
    return {k: v for k, v in doc.items() if k != "_id"}

@invoices_router.post("/generate-monthly")
async def generate_monthly_invoices(request: Request):
    admin = await require_role(request, ["super_admin"])
    period = datetime.now(timezone.utc).strftime("%B %Y")
    customers = await db.customers.find({"status": "active"}, {"_id": 0}).to_list(5000)
    created = 0
    for c in customers:
        existing = await db.invoices.find_one({"customer_id": c["customer_id"], "period": period})
        if existing:
            continue
        invoice_id = f"INV-{datetime.now(timezone.utc).strftime('%Y%m')}-{uuid.uuid4().hex[:6].upper()}"
        due_day = c.get("due_date", 20)
        now = datetime.now(timezone.utc)
        due = now.replace(day=min(due_day, 28))
        if due < now:
            due = due + timedelta(days=30)
        doc = {
            "invoice_id": invoice_id, "customer_id": c["customer_id"],
            "customer_name": c["name"], "amount": c["package_price"],
            "period": period, "description": f"Tagihan Internet {period} - {c['package_name']}",
            "status": "unpaid", "due_date": due.isoformat(),
            "branch_id": c.get("branch_id"),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await db.invoices.insert_one(doc)
        created += 1
    await log_activity(admin["user_id"], "generate_invoices", f"Generated {created} monthly invoices")
    return {"message": f"Generated {created} invoices for {period}"}

@invoices_router.put("/{invoice_id}")
async def update_invoice(invoice_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    body = await request.json()
    body["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.invoices.update_one({"invoice_id": invoice_id}, {"$set": body})
    return await db.invoices.find_one({"invoice_id": invoice_id}, {"_id": 0})

# ==================== PAYMENTS ENDPOINTS ====================

@payments_router.get("")
async def list_payments(request: Request, customer_id: Optional[str] = None):
    user = await get_current_user(request)
    query = {}
    if user["role"] == "pelanggan":
        customer = await db.customers.find_one({"email": user["email"]}, {"_id": 0})
        if customer:
            query["customer_id"] = customer["customer_id"]
        else:
            return []
    if customer_id:
        query["customer_id"] = customer_id
    payments = await db.payments.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return payments

@payments_router.post("")
async def create_payment(data: PaymentCreate, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    payment_id = f"PAY-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
    invoice = await db.invoices.find_one({"invoice_id": data.invoice_id}, {"_id": 0})
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    doc = {
        "payment_id": payment_id, "invoice_id": data.invoice_id,
        "customer_id": data.customer_id, "amount": data.amount,
        "method": data.method, "notes": data.notes,
        "proof_url": data.proof_url, "status": "confirmed",
        "branch_id": invoice.get("branch_id"),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.payments.insert_one(doc)
    # Update invoice status
    await db.invoices.update_one({"invoice_id": data.invoice_id}, {"$set": {"status": "paid", "paid_at": datetime.now(timezone.utc).isoformat()}})
    # If customer was isolated, reactivate
    customer = await db.customers.find_one({"customer_id": data.customer_id}, {"_id": 0})
    if customer and customer.get("status") == "isolated":
        await db.customers.update_one({"customer_id": data.customer_id}, {"$set": {"status": "active"}})
        # Also reactivate PPPoE
        await db.pppoe_accounts.update_many({"customer_id": data.customer_id}, {"$set": {"status": "active"}})
    # Create notification for customer
    await db.notifications.insert_one({
        "notification_id": f"notif_{uuid.uuid4().hex[:8]}",
        "user_id": data.customer_id, "title": "Pembayaran Diterima",
        "message": f"Pembayaran sebesar Rp {data.amount:,.0f} untuk {invoice.get('period', '')} telah dikonfirmasi.",
        "type": "payment", "read": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    await log_activity(admin["user_id"], "create_payment", f"Payment {payment_id} for invoice {data.invoice_id}", "payment", payment_id)
    return {k: v for k, v in doc.items() if k != "_id"}

# ==================== NOTIFICATIONS ENDPOINTS ====================

@notifications_router.get("")
async def list_notifications(request: Request):
    user = await get_current_user(request)
    query = {"user_id": {"$in": [user["user_id"], "all"]}}
    if user["role"] == "pelanggan":
        customer = await db.customers.find_one({"email": user["email"]}, {"_id": 0})
        if customer:
            query = {"user_id": {"$in": [user["user_id"], customer["customer_id"], "all"]}}
    notifs = await db.notifications.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    return notifs

@notifications_router.put("/{notification_id}/read")
async def mark_notification_read(notification_id: str, request: Request):
    await get_current_user(request)
    await db.notifications.update_one({"notification_id": notification_id}, {"$set": {"read": True}})
    return {"message": "Marked as read"}

@notifications_router.post("/mark-all-read")
async def mark_all_read(request: Request):
    user = await get_current_user(request)
    await db.notifications.update_many({"user_id": user["user_id"]}, {"$set": {"read": True}})
    return {"message": "All marked as read"}

# ==================== DASHBOARD ENDPOINTS ====================

@dashboard_router.get("/stats")
async def dashboard_stats(request: Request):
    user = await get_current_user(request)
    query = {} if user["role"] == "super_admin" else {"branch_id": user.get("branch_id")}
    total_customers = await db.customers.count_documents(query)
    active_customers = await db.customers.count_documents({**query, "status": "active"})
    isolated_customers = await db.customers.count_documents({**query, "status": "isolated"})
    total_routers = await db.routers.count_documents(query if query else {})
    total_olts = await db.olts.count_documents(query if query else {})
    # Revenue this month
    month_start = datetime.now(timezone.utc).replace(day=1, hour=0, minute=0, second=0).isoformat()
    payments_this_month = await db.payments.find(
        {"created_at": {"$gte": month_start}}, {"_id": 0, "amount": 1}
    ).to_list(10000)
    total_revenue = sum(p.get("amount", 0) for p in payments_this_month)
    unpaid_invoices = await db.invoices.count_documents({**query, "status": "unpaid"} if query else {"status": "unpaid"})
    total_pppoe = await db.pppoe_accounts.count_documents({"status": "active"})
    return {
        "total_customers": total_customers,
        "active_customers": active_customers,
        "isolated_customers": isolated_customers,
        "suspended_customers": await db.customers.count_documents({**query, "status": "suspended"}),
        "total_routers": total_routers,
        "total_olts": total_olts,
        "total_revenue": total_revenue,
        "unpaid_invoices": unpaid_invoices,
        "active_pppoe": total_pppoe,
        "total_onus": await db.onus.count_documents({}),
    }

@dashboard_router.get("/charts")
async def dashboard_charts(request: Request):
    import random
    await get_current_user(request)
    # Mock chart data
    months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    current_month = datetime.now(timezone.utc).month
    revenue_data = [{"month": months[i], "revenue": random.randint(5000000, 50000000)} for i in range(current_month)]
    user_activity = [{"hour": f"{h}:00", "active": random.randint(20, 200)} for h in range(24)]
    package_dist = [
        {"name": "10 Mbps", "value": random.randint(50, 200)},
        {"name": "20 Mbps", "value": random.randint(100, 400)},
        {"name": "50 Mbps", "value": random.randint(50, 150)},
        {"name": "100 Mbps", "value": random.randint(10, 80)},
    ]
    return {
        "revenue_chart": revenue_data,
        "user_activity": user_activity,
        "package_distribution": package_dist,
    }

# ==================== TICKETS ENDPOINTS ====================

@tickets_router.get("")
async def list_tickets(request: Request, status: Optional[str] = None):
    user = await get_current_user(request)
    query = {}
    if user["role"] == "pelanggan":
        query["user_id"] = user["user_id"]
    if status:
        query["status"] = status
    tickets = await db.tickets.find(query, {"_id": 0}).sort("created_at", -1).to_list(500)
    return tickets

@tickets_router.post("")
async def create_ticket(data: TicketCreate, request: Request):
    user = await get_current_user(request)
    ticket_id = f"TKT-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
    doc = {
        "ticket_id": ticket_id, "user_id": user["user_id"],
        "user_name": user["name"], "subject": data.subject,
        "message": data.message, "priority": data.priority,
        "status": "open",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.tickets.insert_one(doc)
    return {k: v for k, v in doc.items() if k != "_id"}

@tickets_router.put("/{ticket_id}")
async def update_ticket(ticket_id: str, request: Request):
    user = await get_current_user(request)
    body = await request.json()
    body["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.tickets.update_one({"ticket_id": ticket_id}, {"$set": body})
    return await db.tickets.find_one({"ticket_id": ticket_id}, {"_id": 0})

# ==================== ACTIVITY LOGS ENDPOINTS ====================

@logs_router.get("")
async def list_activity_logs(request: Request, limit: int = 100):
    user = await require_role(request, ["super_admin", "admin_cabang"])
    logs = await db.activity_logs.find({}, {"_id": 0}).sort("timestamp", -1).to_list(limit)
    return logs

# ==================== ISOLATION SYSTEM ====================

@app.post("/api/isolation/check")
async def check_and_isolate(request: Request):
    """Check and auto-isolate overdue customers"""
    admin = await require_role(request, ["super_admin"])
    now = datetime.now(timezone.utc)
    overdue_invoices = await db.invoices.find({"status": "unpaid"}, {"_id": 0}).to_list(10000)
    isolated_count = 0
    for inv in overdue_invoices:
        due_str = inv.get("due_date", "")
        try:
            due_date = datetime.fromisoformat(due_str.replace("Z", "+00:00")) if due_str else None
        except Exception:
            continue
        if due_date and due_date.tzinfo is None:
            due_date = due_date.replace(tzinfo=timezone.utc)
        if due_date and now > due_date:
            cid = inv["customer_id"]
            customer = await db.customers.find_one({"customer_id": cid}, {"_id": 0})
            if customer and customer.get("status") == "active":
                await db.customers.update_one({"customer_id": cid}, {"$set": {"status": "isolated"}})
                await db.pppoe_accounts.update_many({"customer_id": cid}, {"$set": {"status": "disabled"}})
                await db.notifications.insert_one({
                    "notification_id": f"notif_{uuid.uuid4().hex[:8]}",
                    "user_id": cid, "title": "Layanan Diisolir",
                    "message": "Layanan internet Anda telah diisolir karena tagihan belum dibayar. Silakan lakukan pembayaran untuk mengaktifkan kembali.",
                    "type": "isolation", "read": False,
                    "created_at": now.isoformat(),
                })
                isolated_count += 1
    await log_activity(admin["user_id"], "auto_isolate", f"Isolated {isolated_count} customers")
    return {"message": f"Isolated {isolated_count} overdue customers"}

# ==================== SEED DATA ====================

@app.post("/api/seed")
async def seed_data():
    """Seed initial data for testing"""
    import random
    # Check if already seeded
    if await db.users.count_documents({}) > 0:
        return {"message": "Data already seeded"}
    
    # Create branches
    branches = [
        {"branch_id": "branch_001", "name": "Cabang Pusat Jakarta", "address": "Jl. Sudirman No. 1, Jakarta", "phone": "021-5551234", "created_at": datetime.now(timezone.utc).isoformat()},
        {"branch_id": "branch_002", "name": "Cabang Bandung", "address": "Jl. Asia Afrika No. 50, Bandung", "phone": "022-4441234", "created_at": datetime.now(timezone.utc).isoformat()},
        {"branch_id": "branch_003", "name": "Cabang Surabaya", "address": "Jl. Tunjungan No. 10, Surabaya", "phone": "031-3331234", "created_at": datetime.now(timezone.utc).isoformat()},
    ]
    await db.branches.insert_many(branches)
    
    # Create users
    users = [
        {"user_id": "user_superadmin", "email": "admin@netcore.id", "password_hash": hash_password("admin123"), "name": "Super Admin", "role": "super_admin", "branch_id": "branch_001", "phone": "081234567890", "is_active": True, "picture": None, "created_at": datetime.now(timezone.utc).isoformat()},
        {"user_id": "user_cabang01", "email": "cabang@netcore.id", "password_hash": hash_password("cabang123"), "name": "Admin Jakarta", "role": "admin_cabang", "branch_id": "branch_001", "phone": "081234567891", "is_active": True, "picture": None, "created_at": datetime.now(timezone.utc).isoformat()},
        {"user_id": "user_teknisi01", "email": "teknisi@netcore.id", "password_hash": hash_password("teknisi123"), "name": "Budi Teknisi", "role": "teknisi", "branch_id": "branch_001", "phone": "081234567892", "is_active": True, "picture": None, "created_at": datetime.now(timezone.utc).isoformat()},
        {"user_id": "user_pelanggan01", "email": "pelanggan@netcore.id", "password_hash": hash_password("pelanggan123"), "name": "Ahmad Pelanggan", "role": "pelanggan", "branch_id": "branch_001", "phone": "081234567893", "is_active": True, "picture": None, "created_at": datetime.now(timezone.utc).isoformat()},
    ]
    await db.users.insert_many(users)
    
    # Create routers
    routers = []
    for i in range(5):
        branch_idx = i % 3
        routers.append({
            "router_id": f"rtr_{i+1:04d}", "name": f"MikroTik-{['Jakarta', 'Bandung', 'Surabaya'][branch_idx]}-{i+1}",
            "ip_address": f"192.168.{88+i}.1", "username": "admin", "password": "admin123",
            "port": 8728, "connection_type": "api", "branch_id": branches[branch_idx]["branch_id"],
            "description": f"Router utama {['Jakarta', 'Bandung', 'Surabaya'][branch_idx]}",
            "status": random.choice(["online", "online", "online", "warning"]),
            "cpu_load": random.randint(5, 45), "memory_usage": random.randint(20, 70),
            "uptime": f"{random.randint(1, 90)}d {random.randint(0, 23)}h",
            "total_pppoe": random.randint(50, 300), "active_pppoe": random.randint(30, 200),
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
    await db.routers.insert_many(routers)
    
    # Create OLTs
    olts = []
    for i in range(3):
        olts.append({
            "olt_id": f"olt_{i+1:04d}", "name": f"OLT-{['Jakarta', 'Bandung', 'Surabaya'][i]}-{i+1}",
            "ip_address": f"10.10.{i+1}.1", "type": "GPON",
            "connection_type": "ssh", "username": "admin", "password": "admin123",
            "community": "public", "branch_id": branches[i]["branch_id"],
            "total_ports": 8, "description": f"OLT GPON {['Jakarta', 'Bandung', 'Surabaya'][i]}",
            "status": "online", "total_onus": random.randint(30, 100),
            "online_onus": random.randint(20, 80),
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
    await db.olts.insert_many(olts)
    
    # Create customers
    packages = [("Paket 10 Mbps", 150000), ("Paket 20 Mbps", 250000), ("Paket 50 Mbps", 400000), ("Paket 100 Mbps", 600000)]
    names = ["Ahmad Yani", "Siti Rahayu", "Budi Santoso", "Dewi Lestari", "Eko Prasetyo", "Fitri Handayani", "Gunawan Wibowo", "Hesti Nugraha", "Irwan Setiawan", "Joko Widodo", "Kartini Sari", "Lukman Hakim", "Maya Angelou", "Nur Hidayah", "Oki Setiana", "Putri Ayu", "Rahmat Hidayat", "Sri Mulyani", "Tono Sucipto", "Umar Bakri"]
    customers = []
    for i, name in enumerate(names):
        pkg = random.choice(packages)
        branch_idx = i % 3
        customers.append({
            "customer_id": f"CUST-{i+1:05d}", "name": name,
            "address": f"Jl. Merdeka No. {random.randint(1, 200)}, RT {random.randint(1,15)}/RW {random.randint(1,10)}, {['Jakarta', 'Bandung', 'Surabaya'][branch_idx]}",
            "phone": f"08{random.randint(1000000000, 9999999999)}",
            "email": f"{name.lower().replace(' ', '.')}@email.com",
            "package_name": pkg[0], "package_price": pkg[1],
            "router_id": routers[branch_idx]["router_id"],
            "olt_id": olts[branch_idx]["olt_id"],
            "onu_id": None, "pppoe_username": f"pppoe_{name.lower().replace(' ', '_')}",
            "status": random.choice(["active", "active", "active", "active", "isolated"]),
            "due_date": 20, "branch_id": branches[branch_idx]["branch_id"],
            "notes": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
    await db.customers.insert_many(customers)
    
    # Create PPPoE accounts
    pppoe_accounts = []
    for c in customers:
        conn_type = random.choice(["ftth", "ftth", "ftth", "wireless"])
        pppoe_accounts.append({
            "pppoe_id": f"pppoe_{uuid.uuid4().hex[:8]}",
            "customer_id": c["customer_id"], "router_id": c["router_id"],
            "username": c["pppoe_username"], "password": "pppoe123",
            "profile": c["package_name"].replace("Paket ", "").replace(" ", ""),
            "service": "pppoe", "status": "active" if c["status"] == "active" else "disabled",
            "connection_type": conn_type,
            "onu_id": None, "ap_name": f"AP-{random.choice(['Ubiquiti','Mikrotik','TP-Link'])}-{random.randint(1,20)}" if conn_type == "wireless" else None,
            "ip_address": None, "mac_address": None,
            "last_login": (datetime.now(timezone.utc) - timedelta(minutes=random.randint(1, 1440))).isoformat() if c["status"] == "active" else None,
            "last_logout": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        # Update customer connection_type
        c["connection_type"] = conn_type
    await db.pppoe_accounts.insert_many(pppoe_accounts)
    await db.customers.drop()
    for c in customers:
        c.pop("_id", None)
    await db.customers.insert_many(customers)
    
    # Create PPPoE Profiles
    pppoe_profiles = [
        {"profile_id": "prof_001", "name": "10Mbps", "rate_limit": "10M/10M", "local_address": "10.10.10.1", "remote_address": "pppoe-pool", "dns_server": "8.8.8.8,8.8.4.4", "router_id": None, "description": "Paket 10 Mbps", "created_at": datetime.now(timezone.utc).isoformat()},
        {"profile_id": "prof_002", "name": "20Mbps", "rate_limit": "20M/20M", "local_address": "10.10.10.1", "remote_address": "pppoe-pool", "dns_server": "8.8.8.8,8.8.4.4", "router_id": None, "description": "Paket 20 Mbps", "created_at": datetime.now(timezone.utc).isoformat()},
        {"profile_id": "prof_003", "name": "50Mbps", "rate_limit": "50M/50M", "local_address": "10.10.10.1", "remote_address": "pppoe-pool", "dns_server": "8.8.8.8,8.8.4.4", "router_id": None, "description": "Paket 50 Mbps", "created_at": datetime.now(timezone.utc).isoformat()},
        {"profile_id": "prof_004", "name": "100Mbps", "rate_limit": "100M/100M", "local_address": "10.10.10.1", "remote_address": "pppoe-pool", "dns_server": "8.8.8.8,8.8.4.4", "router_id": None, "description": "Paket 100 Mbps", "created_at": datetime.now(timezone.utc).isoformat()},
        {"profile_id": "prof_isolir", "name": "Isolir", "rate_limit": "256K/256K", "local_address": "10.10.10.1", "remote_address": "pppoe-pool", "dns_server": "8.8.8.8", "router_id": None, "description": "Profile isolir speed rendah", "created_at": datetime.now(timezone.utc).isoformat()},
    ]
    await db.pppoe_profiles.insert_many(pppoe_profiles)
    
    # Create Internet Packages
    internet_packages = [
        {"package_id": "pkg_001", "name": "NetCore Home 10", "speed_down": "10 Mbps", "speed_up": "10 Mbps", "price": 150000, "description": "Paket rumahan hemat, cocok untuk browsing dan streaming ringan", "features": ["10 Mbps Download", "10 Mbps Upload", "Unlimited Kuota", "Free Router", "Support 24/7"], "is_active": True, "branch_id": None, "created_at": datetime.now(timezone.utc).isoformat()},
        {"package_id": "pkg_002", "name": "NetCore Home 20", "speed_down": "20 Mbps", "speed_up": "20 Mbps", "price": 250000, "description": "Paket keluarga, streaming HD lancar", "features": ["20 Mbps Download", "20 Mbps Upload", "Unlimited Kuota", "Free Router", "Free ONU", "Support 24/7"], "is_active": True, "branch_id": None, "created_at": datetime.now(timezone.utc).isoformat()},
        {"package_id": "pkg_003", "name": "NetCore Pro 50", "speed_down": "50 Mbps", "speed_up": "50 Mbps", "price": 400000, "description": "Paket profesional untuk WFH dan gaming", "features": ["50 Mbps Download", "50 Mbps Upload", "Unlimited Kuota", "Free Router", "Free ONU", "Priority Support", "IP Static Optional"], "is_active": True, "branch_id": None, "created_at": datetime.now(timezone.utc).isoformat()},
        {"package_id": "pkg_004", "name": "NetCore Ultra 100", "speed_down": "100 Mbps", "speed_up": "100 Mbps", "price": 600000, "description": "Paket ultra kecepatan tinggi untuk content creator", "features": ["100 Mbps Download", "100 Mbps Upload", "Unlimited Kuota", "Free Router", "Free ONU", "VIP Support", "Free IP Static", "Free IPTV"], "is_active": True, "branch_id": None, "created_at": datetime.now(timezone.utc).isoformat()},
    ]
    await db.internet_packages.insert_many(internet_packages)
    
    # Create Coverage Areas
    coverage_areas = [
        {"area_id": "area_001", "province": "DKI Jakarta", "district": "Menteng", "village": "Menteng Atas", "branch_id": "branch_001", "status": "active", "description": "Area FTTH", "created_at": datetime.now(timezone.utc).isoformat()},
        {"area_id": "area_002", "province": "DKI Jakarta", "district": "Menteng", "village": "Gondangdia", "branch_id": "branch_001", "status": "active", "description": "Area FTTH", "created_at": datetime.now(timezone.utc).isoformat()},
        {"area_id": "area_003", "province": "DKI Jakarta", "district": "Kemayoran", "village": "Kebon Kosong", "branch_id": "branch_001", "status": "active", "description": "Area FTTH + Wireless", "created_at": datetime.now(timezone.utc).isoformat()},
        {"area_id": "area_004", "province": "DKI Jakarta", "district": "Kemayoran", "village": "Serdang", "branch_id": "branch_001", "status": "active", "description": "Area Wireless", "created_at": datetime.now(timezone.utc).isoformat()},
        {"area_id": "area_005", "province": "Jawa Barat", "district": "Coblong", "village": "Dago", "branch_id": "branch_002", "status": "active", "description": "Area FTTH", "created_at": datetime.now(timezone.utc).isoformat()},
        {"area_id": "area_006", "province": "Jawa Barat", "district": "Coblong", "village": "Lebak Siliwangi", "branch_id": "branch_002", "status": "active", "description": "Area FTTH", "created_at": datetime.now(timezone.utc).isoformat()},
        {"area_id": "area_007", "province": "Jawa Barat", "district": "Bandung Wetan", "village": "Citarum", "branch_id": "branch_002", "status": "active", "description": "Area FTTH + Wireless", "created_at": datetime.now(timezone.utc).isoformat()},
        {"area_id": "area_008", "province": "Jawa Timur", "district": "Genteng", "village": "Genteng", "branch_id": "branch_003", "status": "active", "description": "Area FTTH", "created_at": datetime.now(timezone.utc).isoformat()},
        {"area_id": "area_009", "province": "Jawa Timur", "district": "Tegalsari", "village": "Tegalsari", "branch_id": "branch_003", "status": "active", "description": "Area Wireless", "created_at": datetime.now(timezone.utc).isoformat()},
        {"area_id": "area_010", "province": "DKI Jakarta", "district": "Tanah Abang", "village": "Bendungan Hilir", "branch_id": "branch_001", "status": "coming_soon", "description": "Segera hadir", "created_at": datetime.now(timezone.utc).isoformat()},
    ]
    await db.coverage_areas.insert_many(coverage_areas)
    
    # Create ONUs linked to FTTH customers
    onus = []
    ftth_customers = [c for c, p in zip(customers, pppoe_accounts) if p["connection_type"] == "ftth"]
    for i, c in enumerate(ftth_customers):
        olt_idx = i % 3
        onu_id = f"onu_{uuid.uuid4().hex[:8]}"
        onus.append({
            "onu_id": onu_id, "olt_id": olts[olt_idx]["olt_id"],
            "serial_number": f"ZTEG{uuid.uuid4().hex[:8].upper()}",
            "customer_id": c["customer_id"],
            "port": (i % 8) + 1, "onu_index": i + 1,
            "description": f"ONU {c['name']}",
            "status": "online" if c["status"] == "active" else "offline",
            "rx_power": f"{random.uniform(-28, -15):.2f} dBm",
            "tx_power": f"{random.uniform(-5, 3):.2f} dBm",
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        # Update customer and pppoe_account with onu_id
        await db.customers.update_one({"customer_id": c["customer_id"]}, {"$set": {"onu_id": onu_id}})
    if onus:
        await db.onus.insert_many(onus)
    
    # Create invoices
    invoices = []
    now = datetime.now(timezone.utc)
    for c in customers:
        for m in range(3):
            month = now.month - m
            year = now.year
            if month <= 0:
                month += 12
                year -= 1
            period = f"{['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'][month-1]} {year}"
            paid = random.choice([True, True, True, False]) if m > 0 else random.choice([True, False])
            inv_id = f"INV-{year}{month:02d}-{uuid.uuid4().hex[:6].upper()}"
            due = datetime(year, month, c.get("due_date", 20), tzinfo=timezone.utc)
            invoices.append({
                "invoice_id": inv_id, "customer_id": c["customer_id"],
                "customer_name": c["name"], "amount": c["package_price"],
                "period": period, "description": f"Tagihan Internet {period} - {c['package_name']}",
                "status": "paid" if paid else "unpaid",
                "due_date": due.isoformat(), "branch_id": c["branch_id"],
                "paid_at": due.isoformat() if paid else None,
                "created_at": due.replace(day=1).isoformat(),
            })
    await db.invoices.insert_many(invoices)
    
    # Create payments for paid invoices
    payments = []
    for inv in invoices:
        if inv["status"] == "paid":
            payments.append({
                "payment_id": f"PAY-{uuid.uuid4().hex[:8].upper()}",
                "invoice_id": inv["invoice_id"], "customer_id": inv["customer_id"],
                "amount": inv["amount"], "method": random.choice(["cash", "transfer", "ewallet"]),
                "notes": None, "proof_url": None, "status": "confirmed",
                "branch_id": inv["branch_id"],
                "created_at": inv.get("paid_at", datetime.now(timezone.utc).isoformat()),
            })
    if payments:
        await db.payments.insert_many(payments)
    
    # Create notifications
    notifs = [
        {"notification_id": "notif_001", "user_id": "all", "title": "Sistem Update", "message": "NetCore ISP Management System berhasil diperbarui ke versi terbaru.", "type": "info", "read": False, "created_at": datetime.now(timezone.utc).isoformat()},
        {"notification_id": "notif_002", "user_id": "user_superadmin", "title": "Tagihan Bulanan", "message": "Invoice bulanan Februari 2026 telah dibuat untuk 20 pelanggan.", "type": "billing", "read": False, "created_at": datetime.now(timezone.utc).isoformat()},
    ]
    await db.notifications.insert_many(notifs)
    
    # Create indexes
    await db.users.create_index("email", unique=True)
    await db.users.create_index("user_id", unique=True)
    await db.user_sessions.create_index("session_token")
    await db.customers.create_index("customer_id", unique=True)
    await db.invoices.create_index("invoice_id", unique=True)
    await db.invoices.create_index("customer_id")
    await db.payments.create_index("payment_id")
    await db.routers.create_index("router_id", unique=True)
    await db.olts.create_index("olt_id", unique=True)
    await db.onus.create_index("onu_id")
    await db.activity_logs.create_index("timestamp")
    await db.pppoe_profiles.create_index("profile_id")
    await db.internet_packages.create_index("package_id")
    await db.coverage_areas.create_index("area_id")
    await db.registrations.create_index("registration_id")
    
    return {"message": "Database seeded successfully", "data": {
        "branches": len(branches), "users": len(users), "routers": len(routers),
        "olts": len(olts), "customers": len(customers), "invoices": len(invoices),
        "payments": len(payments), "pppoe_profiles": len(pppoe_profiles),
        "internet_packages": len(internet_packages), "coverage_areas": len(coverage_areas),
        "onus": len(onus),
    }}

# ==================== INCLUDE ALL ROUTERS ====================

app.include_router(auth_router)
app.include_router(users_router)
app.include_router(branches_router)
app.include_router(routers_router)
app.include_router(olts_router)
app.include_router(onus_router)
app.include_router(customers_router)
app.include_router(pppoe_router)
app.include_router(pppoe_profiles_router)
app.include_router(packages_router)
app.include_router(coverage_router)
app.include_router(public_router)
app.include_router(invoices_router)
app.include_router(payments_router)
app.include_router(notifications_router)
app.include_router(dashboard_router)
app.include_router(tickets_router)
app.include_router(logs_router)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
