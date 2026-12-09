/**
 * NEW: Forgot password page (forgot-password.html).
 *   Step 1: the user types their email -> the server sends back their security question.
 *   Step 2: the user answers it and chooses a new password -> the server checks the answer.
 * The server checks everything again (src/services/auth.service.js -> resetPasswordWithAnswer).
 */
import { api } from '../core/api.js';
import { setupPasswordToggles, setBusy, passwordProblems, updatePasswordChecklist } from './auth-shared.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const emailForm = document.getElementById('emailForm');
const resetForm = document.getElementById('resetForm');
const doneBox = document.getElementById('resetDone');
const errorBox = document.getElementById('forgotError');
const intro = document.getElementById('forgotIntro');
const emailInput = emailForm.email;
const answerInput = resetForm.answer;
const newInput = resetForm.newPassword;
const confirmInput = resetForm.confirmPassword;
const rulesList = document.getElementById('passwordRules');

let email = ''; // remembered between step 1 and step 2

function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = !message;
}

/** Show one of the three parts of the page: 'email', 'reset' or 'done'. */
function showStep(step) {
    emailForm.hidden = step !== 'email';
    resetForm.hidden = step !== 'reset';
    doneBox.hidden = step !== 'done';
    intro.textContent = {
        email: 'Enter your email to see your security question.',
        reset: `Resetting the password for ${email}`,
        done: 'All done.'
    }[step];
}

/* ---------- step 1 ---------- */

async function onEmailSubmit(event) {
    event.preventDefault();
    showError('');
    emailForm.classList.add('was-validated');
    emailInput.setCustomValidity(EMAIL_PATTERN.test(emailInput.value.trim()) ? '' : 'invalid');
    if (!emailForm.checkValidity()) {
        emailInput.focus();
        return;
    }

    const button = document.getElementById('continueBtn');
    setBusy(button, true, 'Checking...');
    try {
        email = emailInput.value.trim().toLowerCase();
        // The server answers with a question for ANY email (a made-up one if there is no account),
        // so this page can't be used to find out who has an account.
        document.getElementById('questionText').textContent = await api.auth.forgotPasswordQuestion(email);
        showStep('reset');
        answerInput.focus();
    } catch (error) {
        showError(error.message || 'Something went wrong. Please try again.');
    } finally {
        setBusy(button, false);
    }
}

/* ---------- step 2 ---------- */

function validateResetFields() {
    const answerLength = answerInput.value.trim().length;
    answerInput.setCustomValidity(answerLength >= 2 && answerLength <= 100 ? '' : 'invalid');
    document.getElementById('answerError').textContent = 'Please enter your answer (2 to 100 characters).';
    newInput.setCustomValidity(passwordProblems(newInput.value).length ? 'invalid' : '');
    confirmInput.setCustomValidity(confirmInput.value && confirmInput.value === newInput.value ? '' : 'mismatch');
    return resetForm.checkValidity();
}

async function onResetSubmit(event) {
    event.preventDefault();
    showError('');
    resetForm.classList.add('was-validated');
    if (!validateResetFields()) {
        resetForm.querySelector(':invalid')?.focus();
        return;
    }

    const button = document.getElementById('resetBtn');
    setBusy(button, true, 'Resetting...');
    try {
        await api.auth.resetPassword({ email, answer: answerInput.value.trim(), newPassword: newInput.value });
        resetForm.reset();
        showStep('done');
    } catch (error) {
        if (error.details?.field === 'answer') {
            // Wrong answer: show it under the answer box
            answerInput.setCustomValidity('wrong');
            document.getElementById('answerError').textContent = error.message;
            answerInput.focus();
        } else {
            showError(error.message || 'Your password could not be reset. Please try again.');
        }
    } finally {
        setBusy(button, false);
    }
}

function backToEmail() {
    resetForm.reset();
    resetForm.classList.remove('was-validated');
    updatePasswordChecklist('', rulesList);
    showError('');
    showStep('email');
    emailInput.focus();
}

/* ---------- start ---------- */

emailForm.addEventListener('submit', onEmailSubmit);
resetForm.addEventListener('submit', onResetSubmit);
resetForm.addEventListener('input', () => {
    updatePasswordChecklist(newInput.value, rulesList);
    if (resetForm.classList.contains('was-validated')) validateResetFields();
});
document.getElementById('differentEmailBtn').addEventListener('click', backToEmail);
setupPasswordToggles();
updatePasswordChecklist('', rulesList);
