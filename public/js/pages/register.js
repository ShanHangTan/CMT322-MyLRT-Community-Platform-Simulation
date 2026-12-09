/**
 * Registration page (register.html) - client-side validation.
 * The same rules are checked again on the server (BACKEND), because browser checks can be bypassed.
 * New accounts are always community members; admin accounts are created by the project team.
 */
import { api } from '../core/api.js';
import { redirectAfterLogin, setupPasswordToggles, setBusy, passwordProblems, updatePasswordChecklist } from './auth-shared.js';
import { SECURITY_QUESTIONS } from '../core/security-questions.js';

const form = document.getElementById('registerForm');
const errorBox = document.getElementById('registerError');
const submitBtn = document.getElementById('registerBtn');
const nameInput = form.fullName;
const emailInput = form.email;
const passwordInput = form.password;
const confirmInput = form.confirmPassword;
const questionSelect = form.securityQuestion;   // NEW
const answerInput = form.securityAnswer;        // NEW

// NEW: fill the security question dropdown
for (const [code, text] of Object.entries(SECURITY_QUESTIONS)) {
    questionSelect.append(new Option(text, code));
}

// Letters (any language), spaces, apostrophes, dots and hyphens, e.g. "Siti Nur'ain", "A. Kumar".
const NAME_PATTERN = /^[\p{L}][\p{L} .'-]{1,79}$/u;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// CHANGED: the password rules and the checklist moved to auth-shared.js (also used by forgot-password.js).
const passwordRulesList = document.getElementById('passwordRules');

/** Sets a custom message on each field so the browser and Bootstrap show it as invalid. */
function validateFields() {
    const name = nameInput.value.trim().replace(/\s+/g, ' ');
    nameInput.setCustomValidity(NAME_PATTERN.test(name) ? '' : 'invalid');

    const email = emailInput.value.trim();
    emailInput.setCustomValidity(EMAIL_PATTERN.test(email) ? '' : 'invalid');
    document.getElementById('emailError').textContent = 'Please enter a valid email address.';

    passwordInput.setCustomValidity(passwordProblems(passwordInput.value).length ? 'invalid' : '');
    confirmInput.setCustomValidity(confirmInput.value && confirmInput.value === passwordInput.value ? '' : 'mismatch');

    // NEW: security question + answer
    questionSelect.setCustomValidity(questionSelect.value ? '' : 'required');
    const answerLength = answerInput.value.trim().length;
    answerInput.setCustomValidity(answerLength >= 2 && answerLength <= 100 ? '' : 'invalid');

    return form.checkValidity();
}

function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = !message;
}

async function onSubmit(event) {
    event.preventDefault();
    showError('');
    form.classList.add('was-validated'); // from now on Bootstrap shows red/green borders
    if (!validateFields()) {
        form.querySelector(':invalid')?.focus();
        return;
    }

    setBusy(submitBtn, true, 'Creating account...');
    try {
        const user = await api.auth.register({
            fullName: nameInput.value.trim().replace(/\s+/g, ' '),
            email: emailInput.value.trim().toLowerCase(),
            password: passwordInput.value,
            securityQuestion: questionSelect.value,     // NEW
            securityAnswer: answerInput.value.trim()    // NEW (the server hashes it)
        });
        redirectAfterLogin(user); // the server logs the new member in straight away
    } catch (error) {
        if (error.details?.field === 'email') {
            emailInput.setCustomValidity('taken');
            document.getElementById('emailError').textContent = error.message;
            emailInput.focus();
        } else {
            showError(error.message || 'Registration failed. Please try again.');
        }
        setBusy(submitBtn, false);
    }
}

// Re-check on every keystroke (the old version only checked when the button was pressed).
form.addEventListener('input', () => {
    updatePasswordChecklist(passwordInput.value, passwordRulesList);
    validateFields();
});
form.addEventListener('submit', onSubmit);
setupPasswordToggles();
updatePasswordChecklist(passwordInput.value, passwordRulesList);
