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
    page.wait_for_timeout(13500)

    ok("开考后仍是四名考生", page.locator(".ma-card").count() == 4)
    ok("人评前没有评委面板", page.locator(".ma-judge-panel").count() == 0)
    ok("评委已完成但保持封存", page.locator("button:has-text('提交人评 · 揭晓评委')").count() == 1)
    ok("客观测试徽章已显示", page.locator(".ma-card .ma-test-badge").count() == 4)
    ok("客观测试有通过", page.locator(".ma-card .ma-test-badge[data-s='pass']").count() == 2)
    ok("客观测试有失败", page.locator(".ma-card .ma-test-badge[data-s='fail']").count() == 2)

    page.locator("button:has-text('提交人评 · 揭晓评委')").click()
    page.wait_for_timeout(900)

    ok("提交人评后揭晓评委", page.locator(".ma-judge-panel").count() == 1)
    ok("评委席标题", page.locator(".ma-judge-head h2:has-text('评委席')").count() == 1)
    ok("评委对比四行", page.locator(".ma-judge-table tbody tr").count() == 4)
    ok("显示评委已揭晓", page.locator(".ma-judge-state.done").count() == 1)
    ok("人评仍是第一列", page.locator(".ma-judge-table thead th:has-text('你的人评')").count() == 1)
    ok("评委分单列", page.locator(".ma-judge-table thead th:has-text('评委分')").count() == 1)
    ok("评委声明不计名次", page.locator("text=评委结果不计入冠军、胜场和跨场总榜").count() == 1)
    ok("人评提交后仍可最大化", page.locator(".ma-card").nth(0).locator("[title='最大化看这份答卷']").count() == 1)

    page.locator(".ma-focus-close").click() if page.locator(".ma-focus-close").count() else None
    page.wait_for_timeout(200)
    ok("无 JS 报错", not errors)
    print("----")
    print("failed:", [n for n, passed in checks if not passed])
    browser.close()
