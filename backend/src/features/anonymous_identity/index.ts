// The only public interface of this feature.
export { identitySchema, loadIdentitySecrets, type IdentitySecrets } from "./config.ts";
export { identityRoutes } from "./routes.ts";
export { createIdentity, type Identity, type Visitor } from "./service.ts";
