// Whether this is a dev or e2e build, never live. A constant, so a production build drops what it guards.
export const devBuild = import.meta.env.DEV || import.meta.env.MODE === "test"
