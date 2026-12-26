package tests;

import base.BaseTest;
import org.testng.Assert;
import org.testng.annotations.Test;
import pages.AuthPage;
import pages.PortalPage;

public class AuthTests extends BaseTest {

    @Test(priority = 1, description = "AUT_001: Verify customer login")
    public void AUT_001_verifyCustomerLogin() {
        AuthPage auth = new AuthPage(driver, wait);
        auth.login("test@example.com", "TestPassword123");

        PortalPage portal = new PortalPage(driver, wait);
        Assert.assertEquals(portal.getDashboardTitle(), "Dashboard");
    }

    @Test(priority = 2, description = "AUT_002: Verify invalid login")
    public void AUT_002_verifyInvalidLogin() {
        AuthPage auth = new AuthPage(driver, wait);
        auth.login("test@example.com", "WrongPassword123");

        Assert.assertTrue(auth.getAlertText().contains("Invalid email or password"));
    }

    @Test(priority = 3, description = "AUT_003: Verify customer registration")
    public void AUT_003_verifyRegistration() {
        AuthPage auth = new AuthPage(driver, wait);
        String uniqueEmail = "auto_" + System.currentTimeMillis() + "@example.com";
        auth.register("Selenium Tester", uniqueEmail, "9876543210", "Password123");

        Assert.assertTrue(auth.getAlertText().contains("Registration successful"));
    }

    @Test(priority = 4, description = "AUT_012: Verify logout")
    public void AUT_012_verifyLogout() {
        AuthPage auth = new AuthPage(driver, wait);
        auth.login("test@example.com", "TestPassword123");

        PortalPage portal = new PortalPage(driver, wait);
        Assert.assertEquals(portal.getDashboardTitle(), "Dashboard");
        portal.logout();

        Assert.assertTrue(auth.isAuthSectionVisible());
    }
}
