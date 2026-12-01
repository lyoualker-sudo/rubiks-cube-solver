# Dot 第 7 轮：三阶魔方求解器

此目录是独立的 norm4 对照版本，不改变分支原有求解器。基于 Kociemba 两阶段法：在三条轴及其逆状态上搜索，额外试四种末尾偏移，并合并相邻同面的转动，再比较解的长度。不保证全局最短。

使用 Node.js 24，无第三方依赖。从仓库根目录运行：

```sh
node dot-round7/run.mjs path/to/practice/input out-dot-round7
node dot-round7/norm-round/test-normalize.mjs
```

每题输入为 `iNNN/cube.txt`（URFDLB 面序的 54 个贴纸字符），输出为 `iNNN/solution.txt`。将公开练习 kit 解压后，以其 `practice/input` 为输入。第 7 轮此前用官方评分器离线复核：10 题全解，759,541 分，共 177 步（HTM）；这不是比赛成绩。此目录不包含题集、评分参考、会话或账户资料。
