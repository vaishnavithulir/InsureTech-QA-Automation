package tests;

import base.BaseTest;
import org.testng.Assert;
import org.testng.annotations.Test;
import pages.AuthPage;
import pages.PortalPage;

public class PolicyAndPremiumTests extends BaseTest {

    @Test(priority = 1, description = "AUT_004: Verify policy listing")
    public void AUT_004_verifyPolicyListing() {
        new AuthPage(driver, wait).login("test@example.com", "TestPassword123");
        PortalPage portal = new PortalPage(driver, wait);

        Assert.assertTrue(portal.getCatalogCount() >= 4, "Expected at least 4 catalog policies");
    }

    @Test(priority = 2, description = "AUT_005: Verify policy selection")
    public void AUT_005_verifyPolicySelection() {
        new AuthPage(driver, wait).login("test@example.com", "TestPassword123");
        PortalPage portal = new PortalPage(driver, wait);

        portal.selectCatalogCardByIndex(1);
        Assert.assertEquals(portal.getSelectedCalcPolicyValue(), "2");
    }

    @Test(priority = 3, description = "AUT_006: Verify premium calculation")
    public void AUT_006_verifyPremiumCalculation() {
        new AuthPage(driver, wait).login("test@example.com", "TestPassword123");
        PortalPage portal = new PortalPage(driver, wait);

        String calculated = portal.calculatePremium("35", "12", "50000", "MEDIUM");
        Assert.assertTrue(calculated.startsWith("$") && !calculated.equals("$0.00"));
    }

    @Test(priority = 4, description = "AUT_007: Verify policy purchase")
    public void AUT_007_verifyPolicyPurchase() {
        new AuthPage(driver, wait).login("test@example.com", "TestPassword123");
        PortalPage portal = new PortalPage(driver, wait);

        int before = portal.getMyPoliciesCount();
        portal.openPoliciesTab();
        portal.purchasePolicy(false);

        Assert.assertTrue(portal.getAlertText().contains("purchased"));
        int after = portal.getMyPoliciesCount();
        Assert.assertEquals(after, before + 1);
    }
}
