package tests;

import base.BaseTest;
import org.testng.Assert;
import org.testng.annotations.Test;
import pages.AuthPage;
import pages.PortalPage;

import java.nio.file.Files;
import java.nio.file.Path;

public class ClaimsAndPaymentTests extends BaseTest {

    @Test(priority = 1, description = "AUT_008: Verify claim submission on active policy")
    public void AUT_008_verifyClaimSubmission() {
        new AuthPage(driver, wait).login("test@example.com", "TestPassword123");
        PortalPage portal = new PortalPage(driver, wait);

        String uniqueAmount = String.valueOf(100 + (System.currentTimeMillis() % 400));
        portal.submitClaim("ACTIVE", "2026-07-10", uniqueAmount, "Automated Selenium claim test");

        Assert.assertTrue(portal.getAlertText().contains("submitted"));
    }

    @Test(priority = 2, description = "AUT_009: Verify claim status listing")
    public void AUT_009_verifyClaimStatusListing() {
        new AuthPage(driver, wait).login("test@example.com", "TestPassword123");
        PortalPage portal = new PortalPage(driver, wait);

        Assert.assertTrue(portal.getClaimsCount() >= 1);
    }

    @Test(priority = 3, description = "AUT_010: Verify document upload")
    public void AUT_010_verifyDocumentUpload() throws Exception {
        new AuthPage(driver, wait).login("test@example.com", "TestPassword123");
        PortalPage portal = new PortalPage(driver, wait);

        Path tempDoc = Files.createTempFile("selenium_claim_doc_", ".txt");
        Files.writeString(tempDoc, "Sample medical receipt for Selenium upload test.");

        portal.uploadDocumentToFirstClaim(tempDoc.toAbsolutePath().toString());
        Assert.assertTrue(portal.getAlertText().contains("Document uploaded successfully"));
        Assert.assertTrue(portal.getDocumentsListText().contains(tempDoc.getFileName().toString()));
    }

    @Test(priority = 4, description = "AUT_011: Verify payment listing and retry")
    public void AUT_011_verifyPaymentAndRetry() {
        new AuthPage(driver, wait).login("test@example.com", "TestPassword123");
        PortalPage portal = new PortalPage(driver, wait);

        portal.openPoliciesTab();
        portal.purchasePolicy(true);
        Assert.assertTrue(portal.getAlertText().contains("Payment failed"));

        Assert.assertTrue(portal.getPaymentsCount() >= 1);
        portal.retryFirstFailedPayment();
        Assert.assertTrue(portal.getAlertText().contains("Payment retry succeeded"));
    }

    @Test(priority = 5, description = "AUT_013: Reject claim on expired policy")
    public void AUT_013_verifyExpiredPolicyClaimRejection() {
        new AuthPage(driver, wait).login("test@example.com", "TestPassword123");
        PortalPage portal = new PortalPage(driver, wait);

        portal.submitClaim("EXPIRED", "2026-07-11", "250", "Should be rejected");
        Assert.assertTrue(portal.getAlertText().contains("EXPIRED"));
    }
}
