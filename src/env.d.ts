/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    /** Set by src/middleware.ts on every request. */
    backend: import('./lib/server/backend').Backend;
    /** The signed-in member. Always set on pages and APIs behind the sign-in gate. */
    viewer: import('./lib/session').Viewer | null;
  }
}
