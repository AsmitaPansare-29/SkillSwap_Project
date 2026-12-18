
/**
 * js/auth.js
 * Wires up the login and register forms to the backend API.
 * Redirects users based on their role.
 */
(function () {
  // If already logged in, redirect based on role.
  if (
    Auth.isLoggedIn() &&
    (location.pathname.endsWith('login.html') ||
      location.pathname.endsWith('register.html'))
  ) {
    const user = Auth.getUser();

    window.location.href =
      user && user.role === 'admin'
        ? 'admin.html'
        : 'dashboard.html';

    return;
  }

  const loginForm = document.getElementById('login-form');

  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const errorBox = document.getElementById('form-error');
      const submitBtn = document.getElementById('submit-btn');

      errorBox.style.display = 'none';
      submitBtn.disabled = true;
      submitBtn.textContent = 'Logging in...';

      try {
        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;

        const res = await Api.post('/auth/login', { email, password });

        Auth.setToken(res.data.token);
        Auth.setUser(res.data.user);

        // Redirect based on user role after login.
        window.location.href =
          res.data.user.role === 'admin'
            ? 'admin.html'
            : 'dashboard.html';

      } catch (err) {
        errorBox.textContent = err.message;
        errorBox.style.display = 'block';

        submitBtn.disabled = false;
        submitBtn.textContent = 'Log In';
      }
    });
  }

  const registerForm = document.getElementById('register-form');

  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const errorBox = document.getElementById('form-error');
      const submitBtn = document.getElementById('submit-btn');

      errorBox.style.display = 'none';
      submitBtn.disabled = true;
      submitBtn.textContent = 'Creating account...';

      try {
        const name = document.getElementById('name').value.trim();
        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;

        const res = await Api.post('/auth/register', {
          name,
          email,
          password
        });

        Auth.setToken(res.data.token);
        Auth.setUser(res.data.user);

        window.location.href = 'dashboard.html';

      } catch (err) {
        errorBox.textContent = err.message;
        errorBox.style.display = 'block';

        submitBtn.disabled = false;
        submitBtn.textContent = 'Create Account';
      }
    });
  }
})();
