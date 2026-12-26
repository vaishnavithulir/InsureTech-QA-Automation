package pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.WebDriverWait;

public class AuthPage {
    private final WebDriver driver;
    private final WebDriverWait wait;

    private final By emailInput = By.id("email");
    private final By passwordInput = By.id("password");
    private final By loginButton = By.id("loginButton");

    private final By regNameInput = By.id("regFullName");
    private final By regEmailInput = By.id("regEmail");
    private final By regPhoneInput = By.id("regPhone");
    private final By regPasswordInput = By.id("regPassword");
    private final By registerButton = By.id("registerButton");

    private final By alertBanner = By.id("alertBanner");
    private final By authSection = By.id("authSection");

    public AuthPage(WebDriver driver, WebDriverWait wait) {
        this.driver = driver;
        this.wait = wait;
    }

    public void login(String email, String password) {
        WebElement emailEl = wait.until(ExpectedConditions.visibilityOfElementLocated(emailInput));
        emailEl.clear();
        emailEl.sendKeys(email);

        WebElement passEl = driver.findElement(passwordInput);
        passEl.clear();
        passEl.sendKeys(password);

        driver.findElement(loginButton).click();
    }

    public void register(String fullName, String email, String phone, String password) {
        WebElement nameEl = wait.until(ExpectedConditions.visibilityOfElementLocated(regNameInput));
        nameEl.clear();
        nameEl.sendKeys(fullName);
        driver.findElement(regEmailInput).sendKeys(email);
        driver.findElement(regPhoneInput).sendKeys(phone);
        driver.findElement(regPasswordInput).sendKeys(password);
        driver.findElement(registerButton).click();
    }

    public String getAlertText() {
        return wait.until(ExpectedConditions.visibilityOfElementLocated(alertBanner)).getText();
    }

    public boolean isAuthSectionVisible() {
        return wait.until(ExpectedConditions.visibilityOfElementLocated(authSection)).isDisplayed();
    }
}
