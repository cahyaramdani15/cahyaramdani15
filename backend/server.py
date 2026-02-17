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

# ==================== ONU ENDPOINTS ====================

@onus_router.get("")
async def list_onus(request: Request):
    await get_current_user(request)
    onus = await db.onus.find({}, {"_id": 0}).to_list(1000)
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
    await log_activity(admin["user_id"], "create_onu", f"Added ONU {data.serial_number}", "onu", onu_id)
    return {k: v for k, v in doc.items() if k != "_id"}

@onus_router.put("/{onu_id}")
async def update_onu(onu_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang", "teknisi"])
    body = await request.json()
    body["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.onus.update_one({"onu_id": onu_id}, {"$set": body})
    await log_activity(admin["user_id"], "update_onu", f"Updated ONU {onu_id}", "onu", onu_id)
    return await db.onus.find_one({"onu_id": onu_id}, {"_id": 0})

@onus_router.delete("/{onu_id}")
async def delete_onu(onu_id: str, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    await db.onus.delete_one({"onu_id": onu_id})
    return {"message": "ONU deleted"}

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

# ==================== PPPOE ENDPOINTS ====================

@pppoe_router.get("")
async def list_pppoe(request: Request):
    user = await get_current_user(request)
    query = {} if user["role"] in ["super_admin"] else {"branch_id": user.get("branch_id", "")}
    # PPPoE doesn't have branch_id directly, filter through router
    accounts = await db.pppoe_accounts.find({}, {"_id": 0}).to_list(1000)
    return accounts

@pppoe_router.post("")
async def create_pppoe(data: PPPoECreate, request: Request):
    admin = await require_role(request, ["super_admin", "admin_cabang"])
    pppoe_id = f"pppoe_{uuid.uuid4().hex[:8]}"
    doc = {
        "pppoe_id": pppoe_id, "customer_id": data.customer_id,
        "router_id": data.router_id, "username": data.username,
        "password": data.password, "profile": data.profile,
        "service": data.service, "status": "active",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.pppoe_accounts.insert_one(doc)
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
    await db.pppoe_accounts.delete_one({"pppoe_id": pppoe_id})
    return {"message": "PPPoE deleted"}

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
        pppoe_accounts.append({
            "pppoe_id": f"pppoe_{uuid.uuid4().hex[:8]}",
            "customer_id": c["customer_id"], "router_id": c["router_id"],
            "username": c["pppoe_username"], "password": "pppoe123",
            "profile": c["package_name"].replace("Paket ", "").replace(" ", ""),
            "service": "pppoe", "status": "active" if c["status"] == "active" else "disabled",
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
    await db.pppoe_accounts.insert_many(pppoe_accounts)
    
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
    
    return {"message": "Database seeded successfully", "data": {
        "branches": len(branches), "users": len(users), "routers": len(routers),
        "olts": len(olts), "customers": len(customers), "invoices": len(invoices),
        "payments": len(payments)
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
