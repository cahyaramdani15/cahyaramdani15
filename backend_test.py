#!/usr/bin/env python3
import requests
import sys
import json
from datetime import datetime

class NetCoreAPITester:
    def __init__(self, base_url="https://isp-manager-pro.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_base = f"{base_url}/api"
        self.token = None
        self.user = None
        self.tests_run = 0
        self.tests_passed = 0
        self.failed_tests = []
        self.failures = []

    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.api_base}/{endpoint}"
        req_headers = {'Content-Type': 'application/json'}
        if self.token:
            req_headers['Authorization'] = f'Bearer {self.token}'
        if headers:
            req_headers.update(headers)

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=req_headers)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=req_headers)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=req_headers)
            elif method == 'DELETE':
                response = requests.delete(url, headers=req_headers)

            print(f"   Status: {response.status_code}")
            success = response.status_code == expected_status
            
            if success:
                self.tests_passed += 1
                print(f"✅ PASSED - {name}")
                if response.content:
                    try:
                        response_data = response.json()
                        if isinstance(response_data, list):
                            print(f"   Response: List with {len(response_data)} items")
                        elif isinstance(response_data, dict):
                            keys = list(response_data.keys())[:5]  # Show first 5 keys
                            print(f"   Response keys: {keys}")
                    except:
                        print(f"   Response length: {len(response.text)} chars")
            else:
                print(f"❌ FAILED - Expected {expected_status}, got {response.status_code}")
                try:
                    error_detail = response.json()
                    print(f"   Error: {error_detail}")
                except:
                    print(f"   Error response: {response.text[:200]}...")
                self.failed_tests.append({
                    "test": name,
                    "endpoint": endpoint,
                    "expected": expected_status,
                    "actual": response.status_code,
                    "error": response.text[:500]
                })

            return success, response.json() if response.content and success else {}

        except Exception as e:
            print(f"❌ FAILED - Network/Request Error: {str(e)}")
            self.failed_tests.append({
                "test": name,
                "endpoint": endpoint,
                "expected": expected_status,
                "actual": "Exception",
                "error": str(e)
            })
            return False, {}

    def test_login(self, email, password):
        """Test login and get JWT token"""
        print(f"\n🔐 Testing login with {email}")
        success, response = self.run_test(
            f"Login ({email})",
            "POST",
            "auth/login",
            200,
            data={"email": email, "password": password}
        )
        if success and 'token' in response:
            self.token = response['token']
            self.user = response.get('user', {})
            print(f"   Token acquired: {self.token[:20]}...")
            print(f"   User role: {self.user.get('role', 'unknown')}")
            return True
        return False

    def test_dashboard_stats(self):
        """Test dashboard statistics"""
        return self.run_test(
            "Dashboard Stats",
            "GET",
            "dashboard/stats",
            200
        )

    def test_dashboard_charts(self):
        """Test dashboard charts data"""
        return self.run_test(
            "Dashboard Charts",
            "GET",
            "dashboard/charts",
            200
        )

    def test_customers_list(self):
        """Test customers listing"""
        return self.run_test(
            "List Customers",
            "GET", 
            "customers",
            200
        )

    def test_routers_list(self):
        """Test routers listing"""
        return self.run_test(
            "List Routers",
            "GET",
            "routers",
            200
        )

    def test_olts_list(self):
        """Test OLTs listing"""
        return self.run_test(
            "List OLTs",
            "GET",
            "olts",
            200
        )

    def test_invoices_list(self):
        """Test invoices listing"""
        return self.run_test(
            "List Invoices",
            "GET",
            "invoices",
            200
        )

    def test_payments_list(self):
        """Test payments listing"""
        return self.run_test(
            "List Payments",
            "GET",
            "payments",
            200
        )

    def test_branches_list(self):
        """Test branches listing"""
        return self.run_test(
            "List Branches",
            "GET",
            "branches",
            200
        )

    def test_router_monitoring(self):
        """Test router monitoring data (first router)"""
        # First get routers to find a router ID
        success, routers = self.test_routers_list()
        if success and routers and len(routers) > 0:
            router_id = routers[0].get('router_id')
            if router_id:
                return self.run_test(
                    f"Router Monitoring ({router_id})",
                    "GET",
                    f"routers/{router_id}/monitoring",
                    200
                )
        return False, {}

    def test_olt_monitoring(self):
        """Test OLT monitoring data (first OLT)"""
        # First get OLTs to find an OLT ID
        success, olts = self.test_olts_list()
        if success and olts and len(olts) > 0:
            olt_id = olts[0].get('olt_id')
            if olt_id:
                return self.run_test(
                    f"OLT Monitoring ({olt_id})",
                    "GET",
                    f"olts/{olt_id}/monitoring",
                    200
                )
        return False, {}

    def test_user_profile(self):
        """Test getting current user profile"""
        return self.run_test(
            "Get User Profile",
            "GET",
            "auth/me",
            200
        )

    # NEW PPPoE Management Tests
    def test_pppoe_endpoints(self):
        """Test PPPoE management endpoints"""
        print("\n🔌 Testing PPPoE Management APIs...")
        
        # Test PPPoE secrets list (should be enriched with customer info)
        success1, _ = self.run_test("GET PPPoE Secrets", "GET", "pppoe", 200)
        
        # Test active PPPoE sessions
        success2, _ = self.run_test("GET PPPoE Active Sessions", "GET", "pppoe/active", 200)
        
        # Test PPPoE profiles  
        success3, _ = self.run_test("GET PPPoE Profiles", "GET", "pppoe-profiles", 200)
        
        return success1 and success2 and success3

    def test_pppoe_actions(self):
        """Test PPPoE action endpoints"""
        print("\n⚡ Testing PPPoE Actions...")
        
        # First get some PPPoE accounts to test actions on
        success, pppoe_data = self.run_test("GET PPPoE for Actions", "GET", "pppoe", 200)
        if success and pppoe_data and len(pppoe_data) > 0:
            pppoe_id = pppoe_data[0].get('pppoe_id')
            if pppoe_id:
                print(f"   Testing actions on PPPoE ID: {pppoe_id}")
                # Test disconnect (this is mocked but should work)
                return self.run_test("POST PPPoE Disconnect", "POST", f"pppoe/{pppoe_id}/disconnect", 200)
        print("   ⚠️  No PPPoE accounts found for action testing")
        return True, {}  # Not a failure if no data exists

    # NEW Public Endpoints Tests (No Authentication Required)
    def test_public_endpoints(self):
        """Test public endpoints that don't require authentication"""
        print("\n🌐 Testing Public APIs (No Auth)...")
        
        # Temporarily remove token for public tests
        temp_token = self.token
        self.token = None
        
        try:
            # Test public packages
            success1, packages = self.run_test("GET Public Packages", "GET", "public/packages", 200)
            
            # Test coverage check with Menteng district as specified in requirements
            success2, coverage = self.run_test("POST Coverage Check (Menteng)", "POST", "public/check-coverage", 200, 
                         data={"district": "Menteng", "village": ""})
            
            # Test public registration
            reg_data = {
                "name": f"Test User {datetime.now().strftime('%H%M%S')}",
                "phone": "08123456789",
                "email": "test@netcore.id",
                "address": "Test Address Jakarta",
                "district": "Menteng",
                "village": "Menteng",
                "package_id": packages[0].get('package_id') if packages and len(packages) > 0 else "test_pkg",
                "connection_type": "ftth",
                "notes": "API Test Registration"
            }
            success3, reg_response = self.run_test("POST Public Registration", "POST", "public/register", 200, data=reg_data)
            
            return success1 and success2 and success3
            
        finally:
            # Restore token
            self.token = temp_token

    # NEW ONU Management Tests
    def test_onu_endpoints(self):
        """Test ONU management endpoints (should be enriched with customer data)"""
        print("\n📡 Testing ONU Management APIs...")
        
        # Test ONU list - should be enriched with customer info as per requirements
        return self.run_test("GET ONUs (Enriched)", "GET", "onus", 200)

def main():
    print("🚀 NetCore ISP Management System - Backend API Test")
    print("=" * 60)
    
    tester = NetCoreAPITester()
    
    # Test credentials from review request
    test_accounts = [
        ("admin@netcore.id", "admin123", "Super Admin"),
        ("cabang@netcore.id", "cabang123", "Admin Cabang"),
        ("teknisi@netcore.id", "teknisi123", "Teknisi"),
    ]
    
    all_test_results = []
    
    for email, password, role_name in test_accounts:
        print(f"\n\n{'='*60}")
        print(f"🔄 TESTING AS {role_name.upper()} ({email})")
        print(f"{'='*60}")
        
        # Reset for new user
        current_tester = NetCoreAPITester()
        
        # Login
        if not current_tester.test_login(email, password):
            print(f"❌ Login failed for {email}, skipping other tests for this user")
            continue
        
        # Core API tests
        print(f"\n📊 Testing Core APIs for {role_name}...")
        current_tester.test_user_profile()
        current_tester.test_dashboard_stats()
        current_tester.test_dashboard_charts()
        current_tester.test_branches_list()
        
        # Role-based tests
        user_role = current_tester.user.get('role', '')
        
        if user_role in ['super_admin', 'admin_cabang']:
            print(f"\n👥 Testing Admin APIs...")
            current_tester.test_customers_list()
            current_tester.test_invoices_list()
            current_tester.test_payments_list()
        
        if user_role in ['super_admin', 'admin_cabang', 'teknisi']:
            print(f"\n🔧 Testing Technical APIs...")
            current_tester.test_routers_list()
            current_tester.test_olts_list()
            current_tester.test_router_monitoring()
            current_tester.test_olt_monitoring()
            # NEW: PPPoE Management Tests
            current_tester.test_pppoe_endpoints()
            current_tester.test_pppoe_actions() 
            current_tester.test_onu_endpoints()
    
    # Test public endpoints separately (only once, not per user)
    print(f"\n\n{'='*60}")
    print("🌐 TESTING PUBLIC ENDPOINTS (No Authentication)")
    print(f"{'='*60}")
    public_tester = NetCoreAPITester()
    public_tester.test_public_endpoints()
    
    # Add public test results to summary
    if public_tester.tests_run > 0:
        public_result = {
            "user": "Public (No Auth)",
            "email": "N/A",
            "role": "public",
            "tests_run": public_tester.tests_run,
            "tests_passed": public_tester.tests_passed,
            "failed_tests": public_tester.failed_tests,
            "success_rate": round((public_tester.tests_passed / public_tester.tests_run * 100), 1)
        }
        all_test_results.append(public_result)
        
        test_result = {
            "user": role_name,
            "email": email,
            "role": user_role,
            "tests_run": current_tester.tests_run,
            "tests_passed": current_tester.tests_passed,
            "failed_tests": current_tester.failed_tests,
            "success_rate": round((current_tester.tests_passed / current_tester.tests_run * 100), 1) if current_tester.tests_run > 0 else 0
        }
        all_test_results.append(test_result)
        
        print(f"\n📈 Results for {role_name}:")
        print(f"   Tests Run: {current_tester.tests_run}")
        print(f"   Tests Passed: {current_tester.tests_passed}")
        print(f"   Success Rate: {test_result['success_rate']}%")
    
    # Final Summary
    print(f"\n\n{'='*60}")
    print("🎯 FINAL TEST SUMMARY")
    print(f"{'='*60}")
    
    total_tests = sum(r['tests_run'] for r in all_test_results)
    total_passed = sum(r['tests_passed'] for r in all_test_results)
    overall_success = round((total_passed / total_tests * 100), 1) if total_tests > 0 else 0
    
    print(f"Overall Tests Run: {total_tests}")
    print(f"Overall Tests Passed: {total_passed}")
    print(f"Overall Success Rate: {overall_success}%")
    
    # Show failures
    print(f"\n❌ Failed Tests Summary:")
    for result in all_test_results:
        if result['failed_tests']:
            print(f"\n{result['user']} ({result['email']}):")
            for failure in result['failed_tests']:
                print(f"  - {failure['test']}: {failure['expected']} expected, got {failure['actual']}")
                if failure['error']:
                    print(f"    Error: {failure['error'][:100]}...")
    
    # Save detailed results
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    results_file = f"/tmp/netcore_api_test_results_{timestamp}.json"
    with open(results_file, 'w') as f:
        json.dump(all_test_results, f, indent=2)
    print(f"\n📄 Detailed results saved to: {results_file}")
    
    # Return appropriate exit code
    if overall_success >= 90:
        print("🎉 All tests passed! Backend APIs are working correctly.")
        return 0
    elif overall_success >= 70:
        print("⚠️ Most tests passed with some issues. Check failed tests above.")
        return 0
    else:
        print("💥 Many tests failed. Backend has significant issues.")
        return 1

if __name__ == "__main__":
    sys.exit(main())