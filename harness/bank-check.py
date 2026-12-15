"""题库验收：27 道内置、搜索、选题载入、加题、删自建题。"""

import pathlib

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = (ROOT / "docs" / "preview.html").as_uri()
failed = []


def ok(name, cond):
    print(("PASS " if cond else "FAIL ") + name)
    if not cond:
        failed.append(name)


with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path="/usr/local/bin/chromium",
        args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    )
    page = browser.new_page(viewport={"width": 1500, "height": 1000})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE)
    page.wait_for_selector(".ma-qhead")

    page.get_by_role("button", name="题库").click()
    page.wait_for_selector(".ma-qrow")
    ok("内置 27 道", page.locator(".ma-qrow").count() == 27)

    page.locator(".ma-bank-tools input").fill("鹈鹕")
    page.wait_for_timeout(250)
    ok("搜索命中 4 道", page.locator(".ma-qrow").count() == 4)

    page.locator(".ma-qrow").first.click()
    page.wait_for_timeout(300)
    value = page.locator(".ma-textarea").input_value()
    ok("选题写入完整题面", value.startswith("Create a single self-contained HTML file") and len(value) > 4000)

    page.get_by_role("button", name="题库").click()
    page.wait_for_timeout(250)
    page.get_by_role("button", name="新增题目").click()
    inputs = page.locator(".ma-qform input")
    inputs.nth(0).fill("自测：三句话解释 CAP")
    inputs.nth(1).fill("问答")
    page.locator(".ma-qform-text").fill("用三句话解释 CAP 定理，并给一个反例。")
    page.get_by_role("button", name="保存到题库").click()
    page.wait_for_timeout(500)
    page.locator(".ma-bank-tools input").fill("")
    page.wait_for_timeout(300)
    ok("加题后 28 道", page.locator(".ma-qrow").count() == 28 and page.locator(".ma-qno", has_text="自建").count() == 1)
    ok("自建题排在最前", page.locator(".ma-qrow").first.locator(".ma-qno").inner_text() == "自建")

    page.once("dialog", lambda d: d.accept())
    page.locator(".ma-qrow", has_text="自测：三句话解释 CAP").locator("[title='删除这道自建题']").click()
    page.wait_for_timeout(450)
    ok("删自建题回到 27", page.locator(".ma-qno", has_text="自建").count() == 0)
    ok("无 JS 报错", not errors)

    page.get_by_role("button", name="关闭").click()
    page.wait_for_timeout(200)
    page.get_by_role("button", name="选前 4 个").click()
    page.wait_for_timeout(200)
    enabled = page.locator(".ma-composer-side .ma-btn-primary").is_enabled()
    ok("选完考生可开考", enabled)
    browser.close()

print("----")
print("failed:", failed)
raise SystemExit(1 if failed else 0)