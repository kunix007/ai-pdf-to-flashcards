# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
- 2026-12-16 · 红顶线签名元素一律画 4px 实色红色带（#B3122E），页面其余处禁止 1px 细线分隔；页眉与区块靠色阶与间距分层。 — why: 首绘红顶线被测为 [design-tell:hairline] 告警，4px 色带可避免；细线是测得的老套告警。 (from run_b3a7adee-8e1-design)

## Open issues
- 2026-12-18 · Waffo order read returns waffo_site_not_found for this store (STO_2fn2IUl5ZGmC5a6Dn1EpCh) — store/product linkage missing on the Waffo side. Checkout code is complete and passes 15 offline harness tests; live hosted chec — why: Probed live Waffo API with owner's test keys; get-session on a created session returns waffo_site_not_found. Platform/Waffo follow-up, not a code defect. (from run_81fb01c5-17d)

## Lessons
- 2026-12-17 · AI PDF to Flashcards run 2: contract passed clean after fixing tool_specs given values (no empty strings) and route_compositions tool placement; the mobile success-moment fold fix lives in design_system.variant_defaults. — why: check_design and render_draft measured the fix; rebuilding without it re-breaks [tool-states:fold-action]. (from run_b9fa9693-c38)
- 2026-12-17 · AI PDF to Flashcards 首屏契约定稿：工具白卡 + 顶缘 4px 绯红带；必画 empty/working/success/error 四时刻（error 画在拖放区正下方 + 'Choose another PDF' 恢复动作）；手机页眉品牌与链接分两行防叠压；success 主操作保持前两屏内；拖放区 pressed 用加深填充而非 1px 边线变化；tool_specs 验收案例的 given 不接受空字符串（e — why: render_draft 实测报 [tool-states:fold-action]、页眉文字叠压、Clear 缺 pressed、拖放区按下无可见回应、缺 error 时刻五处阻断；check_design 通过后写入。 (from run_16ea5838-ffe-design)
- 2026-12-17 · AI PDF to Flashcards 设计定稿：4px 实色绯红带 #B3122E 为全站唯一签名元素，层次只靠明度台阶与间距（禁止 1px 细线）；控件边线用 #7A8692（≥3:1），每个控件必须写 :hover/:focus-visible/:active，未就绪主按钮用 aria-disabled + "Add a PDF first"。 — why: 渲染实测曾报手机页眉无导航、控件缺按下态、边线 1.5:1、缺 error 时刻四处阻断；修复已写入契约，后续构建照文档执行，不要再回退到 1px 细线与浅边线。 (from run_5248b748-a90-design)
- 2026-12-16 · 校验器的 components 缺失告警只认 prose 里的英文组件名（Primary button、Upload area 等），契约字段不算；组件规范要写进 prose 用英文名起头。 — why: 首轮把组件规格只放进契约 components 字段，check_design 仍报 components missing；改为 prose 英文名后通过。 (from run_b3a7adee-8e1-design)
