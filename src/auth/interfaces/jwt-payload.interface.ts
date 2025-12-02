export interface JwtPayload {
  sub: string; // user id (required)
  email?: string; // optional
  role?: string; // optional
  iat?: number; // issued at (auto-added by JWT library)
  exp?: number; // expiration (auto-added by JWT library)
}
