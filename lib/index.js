// src/index.ts
/**
* 宿主侧入口。
*
* 这个插件只有浏览器一半：批注全在界面上发生，宿主这边不需要任何东西。留一个
* 空的 apply 只是为了让它能出现在 Loader 里——浏览器那一半由 package.json 的
* dsh.client 声明发现，从 exports["./client"] 装载。
*/
/** 宿主侧不做任何事。 */
function apply() {}
export { apply };
