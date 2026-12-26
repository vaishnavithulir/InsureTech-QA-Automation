package listeners;

import base.BaseTest;
import org.testng.ITestListener;
import org.testng.ITestResult;
import utilities.ScreenshotUtil;

public class TestListener implements ITestListener {

    @Override
    public void onTestSuccess(ITestResult result) {
        System.out.println("[PASS] " + result.getMethod().getMethodName());
    }

    @Override
    public void onTestFailure(ITestResult result) {
        System.out.println("[FAIL] " + result.getMethod().getMethodName());
        Object instance = result.getInstance();
        if (instance instanceof BaseTest) {
            String path = ScreenshotUtil.capture(((BaseTest) instance).getDriver(), result.getMethod().getMethodName());
            if (path != null) {
                System.out.println("Saved failure screenshot: " + path);
            }
        }
    }
}
