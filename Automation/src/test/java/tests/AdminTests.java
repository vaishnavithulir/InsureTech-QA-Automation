package tests;

import base.BaseTest;
import org.testng.Assert;
import org.testng.annotations.Test;
import pages.AuthPage;
import pages.PortalPage;

public class AdminTests extends BaseTest {

    @Test(priority = 1, description = "AUT_014: Prevent customer access to Admin Dashboard")
    public void AUT_014_verifyAdminTabHiddenForCustomer() {
        new AuthPage(driver, wait).login("test@example.com", "TestPassword123");
        PortalPage portal = new PortalPage(driver, wait);

        Assert.assertEquals(portal.getDashboardTitle(), "Dashboard");
        Assert.assertFalse(portal.isAdminTabVisible(), "Admin tab should be hidden for customer");
    }

    @Test(priority = 2, description = "AUT_015: Admin views customer applied policies and approves claim")
    public void AUT_015_verifyAdminViewsPoliciesAndApprovesClaim() {
        new AuthPage(driver, wait).login("admin@insuretech.local", "Admin@123");
        PortalPage portal = new PortalPage(driver, wait);

        Assert.assertTrue(portal.isAdminTabVisible());
        Assert.assertTrue(portal.getAdminCustomerPoliciesCount() >= 1);

        portal.approveFirstClaimAsAdmin();
        Assert.assertTrue(portal.getAlertText().contains("SETTLED"));
    }
}
