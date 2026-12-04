/**
 * 构建时的文本导入。
 *
 * PDF.js 的 Worker 是一段要原样交给 `new Worker` 的源码，不是模块：它必须以字符串
 * 进产物，不能当 import 打进来。构建配置为这一条路径准备了一个加载器，这里只补上
 * 类型，让编译器知道 `?raw` 结尾的东西是字符串。
 */
declare module '*?raw' {
  const source: string
  export default source
}
