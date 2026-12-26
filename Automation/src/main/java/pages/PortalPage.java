package pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.Select;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.util.List;

public class PortalPage {
    private final WebDriver driver;
    private final WebDriverWait wait;

    private final By dashboardTitle = By.id("dashboardTitle");
    private final By logoutButton = By.id("logoutButton");
    private final By alertBanner = By.id("alertBanner");

    private final By tabPolicies = By.id("tabPolicies");
    private final By tabMyPolicies = By.id("tabMyPolicies");
    private final By tabClaims = By.id("tabClaims");
    private final By tabPayments = By.id("tabPayments");
    private final By tabAdmin = By.id("tabAdmin");

    private final By catalogCards = By.cssSelector("#policyCatalogList .catalog-item");
    private final By calcPolicySelect = By.id("calcPolicySelect");
    private final By calcAge = By.id("calcAge");
    private final By calcDuration = By.id("calcDuration");
    private final By calcCoverage = By.id("calcCoverage");
    private final By calcRisk = By.id("calcRisk");
    private final By calculatePremiumButton = By.id("calculatePremiumButton");
    private final By calculatedPremiumOutput = By.id("calculatedPremiumOutput");
    private final By simulateFailureCheckbox = By.id("simulatePaymentFailureCheckbox");
    private final By purchasePolicyButton = By.id("purchasePolicyButton");

    private final By myPoliciesRows = By.cssSelector("#myPoliciesTable tbody tr");

    private final By claimPolicySelect = By.id("claimPolicySelect");
    private final By claimIncidentDate = By.id("claimIncidentDate");
    private final By claimAmount = By.id("claimAmount");
    private final By claimDescription = By.id("claimDescription");
    private final By submitClaimButton = By.id("submitClaimButton");
    private final By claimsRows = By.cssSelector("#claimsTable tbody tr");

    private final By docClaimSelect = By.id("docClaimSelect");
    private final By docFileInput = By.id("docFileInput");
    private final By uploadDocumentButton = By.id("uploadDocumentButton");
    private final By claimDocumentsList = By.id("claimDocumentsList");

    private final By paymentsRows = By.cssSelector("#paymentsTable tbody tr");
    private final By adminCustomerPoliciesRows = By.cssSelector("#adminCustomerPoliciesTable tbody tr");
    private final By adminApproveButtons = By.cssSelector("#adminClaimsTable button[data-status='APPROVED']");

    public PortalPage(WebDriver driver, WebDriverWait wait) {
        this.driver = driver;
        this.wait = wait;
    }

    public String getDashboardTitle() {
        return wait.until(ExpectedConditions.visibilityOfElementLocated(dashboardTitle)).getText();
    }

    public String getAlertText() {
        return wait.until(ExpectedConditions.visibilityOfElementLocated(alertBanner)).getText();
    }

    public void logout() {
        wait.until(ExpectedConditions.elementToBeClickable(logoutButton)).click();
    }

    public void openPoliciesTab() {
        wait.until(ExpectedConditions.elementToBeClickable(tabPolicies)).click();
    }

    public void openMyPoliciesTab() {
        wait.until(ExpectedConditions.elementToBeClickable(tabMyPolicies)).click();
    }

    public void openClaimsTab() {
        wait.until(ExpectedConditions.elementToBeClickable(tabClaims)).click();
    }

    public void openPaymentsTab() {
        wait.until(ExpectedConditions.elementToBeClickable(tabPayments)).click();
    }

    public void openAdminTab() {
        wait.until(ExpectedConditions.elementToBeClickable(tabAdmin)).click();
    }

    public boolean isAdminTabVisible() {
        List<WebElement> els = driver.findElements(tabAdmin);
        return !els.isEmpty() && els.get(0).isDisplayed();
    }

    public int getCatalogCount() {
        wait.until(ExpectedConditions.visibilityOfElementLocated(catalogCards));
        return driver.findElements(catalogCards).size();
    }

    public void selectCatalogCardByIndex(int index) {
        List<WebElement> buttons = driver.findElements(By.cssSelector("#policyCatalogList [data-select-catalog]"));
        buttons.get(index).click();
    }

    public String getSelectedCalcPolicyValue() {
        return new Select(driver.findElement(calcPolicySelect)).getFirstSelectedOption().getAttribute("value");
    }

    public String calculatePremium(String age, String duration, String coverage, String risk) {
        WebElement ageEl = driver.findElement(calcAge);
        ageEl.clear();
        ageEl.sendKeys(age);

        WebElement durEl = driver.findElement(calcDuration);
        durEl.clear();
        durEl.sendKeys(duration);

        WebElement covEl = driver.findElement(calcCoverage);
        covEl.clear();
        covEl.sendKeys(coverage);

        new Select(driver.findElement(calcRisk)).selectByValue(risk);
        driver.findElement(calculatePremiumButton).click();

        return wait.until(ExpectedConditions.visibilityOfElementLocated(calculatedPremiumOutput)).getText();
    }

    public void purchasePolicy(boolean simulateFailure) {
        WebElement cb = driver.findElement(simulateFailureCheckbox);
        if (cb.isSelected() != simulateFailure) {
            cb.click();
        }
        driver.findElement(purchasePolicyButton).click();
    }

    public int getMyPoliciesCount() {
        openMyPoliciesTab();
        return driver.findElements(myPoliciesRows).size();
    }

    public void selectClaimPolicyByStatus(String statusText) {
        Select select = new Select(wait.until(ExpectedConditions.visibilityOfElementLocated(claimPolicySelect)));
        for (WebElement opt : select.getOptions()) {
            if (opt.getText().contains(statusText)) {
                select.selectByVisibleText(opt.getText());
                return;
            }
        }
        throw new IllegalStateException("No policy found with status: " + statusText);
    }

    public void submitClaim(String statusText, String incidentDate, String amount, String description) {
        openClaimsTab();
        selectClaimPolicyByStatus(statusText);
        driver.findElement(claimIncidentDate).sendKeys(incidentDate);
        driver.findElement(claimAmount).sendKeys(amount);
        driver.findElement(claimDescription).sendKeys(description);
        driver.findElement(submitClaimButton).click();
    }

    public int getClaimsCount() {
        openClaimsTab();
        return driver.findElements(claimsRows).size();
    }

    public void uploadDocumentToFirstClaim(String absoluteFilePath) {
        openClaimsTab();
        wait.until(ExpectedConditions.visibilityOfElementLocated(docClaimSelect));
        driver.findElement(docFileInput).sendKeys(absoluteFilePath);
        driver.findElement(uploadDocumentButton).click();
    }

    public String getDocumentsListText() {
        return wait.until(ExpectedConditions.visibilityOfElementLocated(claimDocumentsList)).getText();
    }

    public int getPaymentsCount() {
        openPaymentsTab();
        return driver.findElements(paymentsRows).size();
    }

    public void retryFirstFailedPayment() {
        openPaymentsTab();
        WebElement retryBtn = wait.until(
                ExpectedConditions.elementToBeClickable(By.cssSelector("#paymentsTable button[data-retry-payment]"))
        );
        retryBtn.click();
    }

    public int getAdminCustomerPoliciesCount() {
        openAdminTab();
        wait.until(ExpectedConditions.visibilityOfElementLocated(adminCustomerPoliciesRows));
        return driver.findElements(adminCustomerPoliciesRows).size();
    }

    public void approveFirstClaimAsAdmin() {
        openAdminTab();
        WebElement approveBtn = wait.until(ExpectedConditions.elementToBeClickable(adminApproveButtons));
        approveBtn.click();
    }
}
