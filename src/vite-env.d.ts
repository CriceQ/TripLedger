/**
 * @file vite-env.d.ts — Vite 客户端类型
 * @description 引入 Vite 客户端类型，并声明构建期注入的应用版本号。
 */
/// <reference types="vite/client" />

/** 由 vite.config.ts 的 define 注入，值来自 package.json 的 version。 */
declare const __APP_VERSION__: string
