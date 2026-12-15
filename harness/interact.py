import pathlib

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = (ROOT / "docs" / "preview.html").as_uri()

checks = []


def ok(name, condition):
    checks.append((name, bool(condition)))
    print(("PASS" if condition else "FAIL"), name)


with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path="/usr/local/bin/chromium",
        args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-gpu"],
    )
    page = browser.new_page(viewport={"width": 1500, "height": 1200}, device_scale_factor=1)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "?auto=1")
    page.wait_for_selector(".ma-card")
    page.wait_for_timeout(10500)

    titles = lambda: page.evaluate("Array.from(document.querySelectorAll('.ma-card .ma-card-title b')).map(n=>n.textContent)")
    ok("默认盲评编号", titles()[:4] == ["模型 01", "模型 02", "模型 03", "模型 04"])

    page.locator("text=全部揭秘").click()
    page.wait_for_timeout(400)
    revealed = titles()
    ok("一键全部揭秘", all("模型" not in t for t in revealed))
    ok("按钮切换为恢复匿名", page.locator("text=恢复匿名").count() == 1)
    page.locator("text=恢复匿名").click()
    page.wait_for_timeout(300)
    ok("恢复匿名", titles() == ["模型 01", "模型 02", "模型 03", "模型 04"])

    page.locator(".ma-card").nth(2).locator("[title='从并排视图隐藏这个面板']").click()
    page.wait_for_timeout(300)
    ok("隐藏面板", page.locator(".ma-card").count() == 3)
    page.locator("text=已隐藏 1 · 恢复").click()
    page.wait_for_timeout(300)
    ok("恢复全部面板", page.locator(".ma-card").count() == 4)

    def order():
        return page.evaluate(
            "Array.from(document.querySelectorAll('.ma-rank-table tbody tr')).map(tr=>tr.querySelector('.ma-no').textContent)"
        )

    start = order()
    target = start[-1]
    for _ in range(3):
        page.locator(f".ma-rank-table tbody tr:has(.ma-no:text-is('{target}'))").locator("[title='上移一位']").click()
        page.wait_for_timeout(450)
    moved = order()
    ok("手动调序生效", moved[0] == start[-1] and sorted(moved) == sorted(start))

    # 存档里验证持久化
    page.locator("text=存档 · 总榜").first.click()
    page.wait_for_timeout(500)
    page.locator(".ma-run-row").first.locator("text=查看答卷").click()
    page.wait_for_timeout(700)
    stored = order()
    ok("排名已落档（重开存档顺序一致）", stored == moved)

    # 存档里也能揭秘
    page.locator(".ma-card").nth(0).locator("[title='揭晓这个模型是谁']").click()
    page.wait_for_timeout(250)
    ok("存档里可手动揭秘", "模型" not in titles()[0])

    # 最大化 + Esc
    page.locator(".ma-card").nth(0).locator("[title='最大化看这份答卷']").click()
    page.wait_for_timeout(300)
    ok("最大化打开", page.locator(".ma-focus").count() == 1)
    page.keyboard.press("Escape")
    page.wait_for_timeout(300)
    ok("Esc 退出最大化", page.locator(".ma-focus").count() == 0)

    # 多类型渲染：代码块 / 表格
    ok("代码块渲染", page.locator(".ma-code").count() >= 1)
    ok("表格渲染", page.locator(".ma-md-table").count() >= 1)
    ok("Markdown 标题渲染", page.locator(".ma-md h2").count() >= 1)

    ok("无 JS 报错", not errors)
    print("----")
    print("failed:", [n for n, passed in checks if not passed])
    browser.close()