import type { APIRoute } from 'astro';

export const prerender = false;

export const POST: APIRoute = async ({ locals, redirect }) => {
  await locals.backend.signOut();
  return redirect('/sign-in?signedOut=1', 303);
};
