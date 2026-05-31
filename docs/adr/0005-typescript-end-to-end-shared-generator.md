# TypeScript end-to-end; the Generator and Word List are a shared package

Client and server are both TypeScript in a monorepo. The Generator, the Word List,
and the geometry of a Find live in a single shared module that both sides import.

The server validates a Find by re-deriving the exact cells the client saw, so the
two Generators must be **bit-identical**. Sharing one module guarantees parity *by
construction* — there is no second implementation to drift. The alternative (a
non-JS backend) means implementing the Markov Generator twice, forbidding floats,
pinning an integer PRNG and hash, and guarding parity with cross-language golden
vectors forever — a standing divergence risk and a real testing burden, justified
only by a hard pull toward another language, which we do not have.

A consequence already accepted elsewhere: shipping the Generator and Word List to the
client makes the grid auto-solvable (ADR-0002). The server is plain Node
(Fastify/Hono/Express-class).
