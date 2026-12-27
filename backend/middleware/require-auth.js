export function requireAuth(auth) {
  return async function authenticateRequest(req, res, next) {
    const session = await auth.api.getSession({
      headers: new Headers(req.headers),
    });

    if (!session) {
      return res.status(401).json({ message: "Sign in to access this resource." });
    }

    req.session = session;
    return next();
  };
}
