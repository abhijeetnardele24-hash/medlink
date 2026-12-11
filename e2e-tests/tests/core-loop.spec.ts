import { test, expect } from '@playwright/test';

const runId = Date.now();
const patientEmail = `patient-${runId}@test.local`;
const doctorEmail = `doctor-${runId}@test.local`;
const password = 'Password123!';

test.describe('Core E2E Loop', () => {
  test.describe.configure({ mode: 'serial' });

  let patientPage: any;
  let doctorPage: any;

  test.beforeAll(async ({ browser }) => {
    patientPage = await browser.newPage();
    doctorPage = await browser.newPage();
  });

  test.afterAll(async () => {
    await patientPage.close();
    await doctorPage.close();
  });

  test('Doctor signs up and completes onboarding', async () => {
    await doctorPage.goto('http://localhost:5173/signup');
    await doctorPage.fill('input[type="email"]', doctorEmail);
    await doctorPage.fill('input[type="password"]', password);
    await doctorPage.locator('input[type="text"]').fill(`Dr. Playwright ${runId}`);
    await doctorPage.locator('input[type="tel"]').fill(`9999999999`);
    await doctorPage.click('button[type="submit"]');

    await expect(doctorPage).toHaveURL('http://localhost:5173/onboarding', { timeout: 15000 });
    await doctorPage.fill('input[name="hospital"]', 'Playwright Hospital');
    await doctorPage.fill('input[name="speciality"]', 'General Medicine');
    await doctorPage.fill('input[name="education"]', 'MBBS, MD');
    await doctorPage.fill('input[name="experience"]', '5');
    await doctorPage.fill('input[name="registration"]', `REG-${runId}`);
    await doctorPage.fill('input[name="consultationFee"]', '500');
    await doctorPage.click('button[type="submit"]');
    
    // Doctor is auto-verified upon onboarding in the current 2-portal architecture
    await expect(doctorPage).toHaveURL('http://localhost:5173/', { timeout: 10000 });
  });

  test('Doctor sets availability', async () => {
    await doctorPage.reload();
    
    await doctorPage.click('text=Availability');
    
    // Set a date (e.g. tomorrow)
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dateStr = tomorrow.toISOString().split('T')[0];
    
    await doctorPage.fill('input[id="date"]', dateStr);
    await doctorPage.fill('input[id="startTime"]', '09:00');
    await doctorPage.fill('input[id="endTime"]', '17:00');
    await doctorPage.click('button[type="submit"]');
    
    // Assuming it adds successfully
    await expect(doctorPage.locator('text=Successfully published')).toBeVisible({ timeout: 10000 });
  });

  test('Patient signs up, searches, and books the doctor', async () => {
    await patientPage.goto('http://localhost:5176/signup');
    await patientPage.fill('input[type="email"]', patientEmail);
    await patientPage.fill('input[type="password"]', password);
    await patientPage.locator('input[type="text"]').fill(`Patient Playwright`);
    await patientPage.locator('input[type="tel"]').fill('9999999999');
    await patientPage.click('button[type="submit"]');

    await expect(patientPage).toHaveURL('http://localhost:5176/', { timeout: 15000 });

    // The patient dashboard lists all doctors. We find our test doctor's card and click Book Appointment.
    const doctorCard = patientPage.locator(`.glass-panel:has-text("Dr. Playwright ${runId}")`).first();
    await doctorCard.locator('a:has-text("Book Appointment")').click();
    
    await expect(patientPage).toHaveURL(/.*doctor\/.*/);
    // Select the slot we just created. It could be formatted differently depending on locale,
    // so we'll just select the first available slot in the grid.
    await patientPage.locator('label:has-text("Available Time Slots")').locator('..').locator('div > div').first().click();
    
    // Complete payment (mock razorpay) - use route intercept to mock the script
    await patientPage.route('https://checkout.razorpay.com/v1/checkout.js', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: `
          window.Razorpay = function(options) {
            this.open = () => {
              setTimeout(() => {
                options.handler({
                  razorpay_order_id: 'mock_order_' + Date.now(),
                  razorpay_payment_id: 'mock_payment_' + Date.now(),
                  razorpay_signature: 'mock_signature'
                });
              }, 500);
            };
            this.on = () => {};
          };
        `
      });
    });
    
    // Confirm booking (which loads Razorpay script)
    await patientPage.click('button:has-text("Confirm Booking")');
    // Because of the mock, it will automatically call the success handler after 500ms
    // which then verifies payment and navigates to dashboard
    
    await expect(patientPage).toHaveURL('http://localhost:5176/', { timeout: 15000 });

    // --- Consultation ---
    // Patient joins room
    const historyCard = patientPage.locator('text=Patient Playwright').locator('..').locator('..').first(); // Actually the history page shows the concern. Let's just click Join Room in history if it exists, or go to dashboard to join.
    // Wait, the appointment might not be "ended" yet so it won't show in history.
    // Patient should go to Dashboard (Upcoming Appointments)
    await patientPage.click('text=Dashboard');
    // We expect a "Join Room" or "Join Call" button.
    const patientJoinBtn = patientPage.locator('button:has-text("Join Room")').first();
    await expect(patientJoinBtn).toBeVisible({ timeout: 10000 });
    await patientJoinBtn.click();
    await expect(patientPage).toHaveURL(/.*consultation\/.*/);

    // Doctor joins room
    await doctorPage.reload();
    await doctorPage.click('text=Dashboard');
    const doctorJoinBtn = doctorPage.locator('button:has-text("Join Room")').first();
    await expect(doctorJoinBtn).toBeVisible({ timeout: 10000 });
    await doctorJoinBtn.click();
    await expect(doctorPage).toHaveURL(/.*consultation\/.*/);

    // --- Prescription ---
    // Wait for the room to connect (optional, but we can just click Prescribe)
    await doctorPage.click('button:has-text("Prescribe")');
    
    // Search medicine (we seeded Amoxicillin 500mg)
    await doctorPage.fill('input[placeholder="Search medicines..."]', 'Amoxicillin');
    await doctorPage.click('text=Amoxicillin 500mg');
    await doctorPage.fill('input[placeholder="Instructions (e.g. 1 pill after meals)"]', '1 pill twice a day');
    await doctorPage.check('input[type="checkbox"]'); // Recommend flag
    
    await doctorPage.click('button:has-text("Issue Prescription & End Call")');
    
    // Once issued, doctor navigates back to dashboard and patient sees record in History
    await expect(doctorPage).toHaveURL('http://localhost:5173/', { timeout: 10000 });
    await patientPage.goto('http://localhost:5176/history');
    await expect(patientPage.locator('text=Medical History')).toBeVisible({ timeout: 10000 });
  });
});
