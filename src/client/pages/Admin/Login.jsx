import React from 'react';
import { Head, Link, useForm, usePage } from '@inertiajs/react';

export default function Login() {
  const { returnTo = '/admin' } = usePage().props;
  const form = useForm({ email: '', password: '', returnTo });
  function submit(event) {
    event.preventDefault();
    if (form.processing) return;
    form.post('/admin/login', { onFinish: () => form.reset('password') });
  }
  return <main className="login">
    <Head title="Owner sign in" />
    <form className="panel login-panel" onSubmit={submit}>
      <img src="/images/logo.png" alt="LaxmanRekha Accessories" />
      <h1>Owner sign in</h1>
      <label>Email<input type="email" autoComplete="username" required value={form.data.email} onChange={e => form.setData('email', e.target.value)} /></label>
      <label>Password<input type="password" autoComplete="current-password" required value={form.data.password} onChange={e => form.setData('password', e.target.value)} /></label>
      <input type="hidden" name="returnTo" value={form.data.returnTo} />
      {form.errors.email && <p className="field-error" role="alert">{form.errors.email}</p>}
      <button className="button" type="submit" disabled={form.processing}>{form.processing ? 'Signing in…' : 'Sign in'}</button>
      <Link href="/">← Back to store</Link>
    </form>
  </main>;
}
