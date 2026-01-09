// public/password-reset.js

document.addEventListener('DOMContentLoaded', () => {
    // Use relative URLs so it works regardless of how the site is served
    const API_URL = ''; // Empty string for relative URLs

    // --- לוגיקה עבור עמוד "שכחתי סיסמה" (forgot-password.html) ---
    const forgotPasswordForm = document.getElementById('forgotPasswordForm');
    const forgotPasswordMessage = document.getElementById('forgotPasswordMessage');

    if (forgotPasswordForm) {
        forgotPasswordForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            forgotPasswordMessage.textContent = 'שולח בקשה...';
            forgotPasswordMessage.style.color = 'blue';

            const email = document.getElementById('forgotPasswordEmail').value;

            try {
                const response = await fetch(`${API_URL}/api/forgot-password`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ email }),
                    credentials: 'include' // חשוב לשליחת קוקיז (אם יש)
                });

                const data = await response.json();

                if (response.ok) {
                    forgotPasswordMessage.textContent = data.message;
                    forgotPasswordMessage.style.color = 'green';
                    // אופציונלי: לנקות את שדה המייל לאחר שליחה מוצלחת
                    document.getElementById('forgotPasswordEmail').value = '';
                } else {
                    throw new Error(data.message || 'שגיאה בשליחת בקשה לאיפוס סיסמה.');
                }
            } catch (error) {
                forgotPasswordMessage.textContent = `שגיאה: ${error.message}`;
                forgotPasswordMessage.style.color = 'red';
                console.error('Forgot password error:', error);
            }
        });
    }

    // --- לוגיקה עבור עמוד "איפוס סיסמה" (reset-password.html) ---
    const resetPasswordForm = document.getElementById('resetPasswordForm');
    const resetMessage = document.getElementById('resetMessage');

    if (resetPasswordForm) {
        // קבלת הטוקן מה-URL
        const urlParams = new URLSearchParams(window.location.search);
        const token = urlParams.get('token');

        if (!token) {
            resetMessage.textContent = 'שגיאה: קישור איפוס סיסמה אינו חוקי או חסר.';
            resetMessage.className = 'error';
            resetPasswordForm.style.display = 'none'; // הסתרת הטופס
            return; // עצירת ביצוע אם אין טוקן
        }

        resetPasswordForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            resetMessage.textContent = 'מאפס סיסמה...';
            resetMessage.className = '';

            const newPassword = document.getElementById('newPassword').value;
            const confirmPassword = document.getElementById('confirmPassword').value;

            if (newPassword !== confirmPassword) {
                resetMessage.textContent = 'הסיסמאות אינן תואמות.';
                resetMessage.className = 'error';
                return;
            }

            if (newPassword.length < 6) { // וולידציה בסיסית של אורך סיסמה
                resetMessage.textContent = 'הסיסמה חייבת להכיל לפחות 6 תווים.';
                resetMessage.className = 'error';
                return;
            }

            try {
                const response = await fetch(`${API_URL}/api/reset-password`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ token, newPassword }),
                    credentials: 'include' // חשוב לשליחת קוקיז (אם יש)
                });

                const data = await response.json();

                if (response.ok) {
                    resetMessage.textContent = data.message + ' הנך מועבר/ת למסך הכניסה...';
                    resetMessage.className = 'success';
                    // לאחר איפוס מוצלח, הפנה למסך הכניסה
                    setTimeout(() => {
                        window.location.href = '/index.html';
                    }, 3000);
                } else {
                    throw new Error(data.message || 'שגיאה באיפוס הסיסמה.');
                }
            } catch (error) {
                resetMessage.textContent = `שגיאה: ${error.message}`;
                resetMessage.className = 'error';
                console.error('Reset password error:', error);
            }
        });
    }
});