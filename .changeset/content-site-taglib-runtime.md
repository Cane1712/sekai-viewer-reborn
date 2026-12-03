---
"@apps/content-site": patch
---

Audio downloads work again in the content-site container image. The event BGM, music, and MySekai soundtrack download endpoints answered 500 in 0.2.0 with `ERR_MODULE_NOT_FOUND: Cannot find package 'taglib-wasm'`: adapter-node keeps `taglib-wasm` external, and the runner stage copied only `build/`. The image now ships the locked `taglib-wasm` and its runtime dependency `@msgpack/msgpack` in `/app/node_modules`, and the Docker image smoke test checks that every static package import in the server build resolves inside the container.
