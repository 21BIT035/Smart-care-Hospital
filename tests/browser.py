"""Optional Playwright smoke test against a running demo. Uses only the demo admin."""
from playwright.sync_api import sync_playwright
import os

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('SC_BROWSER') or None)
    p=b.new_page(viewport={'width':1440,'height':950})
    errors=[]
    p.on('pageerror', lambda e:errors.append(str(e)))
    p.set_default_timeout(7000)
    p.goto('http://127.0.0.1:4000')
    p.locator('[name=email]').fill('admin@smartcare.test')
    p.locator('[name=password]').fill('SmartDemo!42')
    p.get_by_text('Sign in',exact=True).click()
    p.locator('h1').filter(has_text='Hospital overview').wait_for()
    for width in [1440,390]:
        p.set_viewport_size({'width':width,'height':920})
        for path in ['','patients','beds','equipment','monitoring','predictions','alerts','reports','staff','audit','settings']:
            if width<960:
                p.get_by_label("Toggle menu").click()
            p.locator('nav a[href="/'+path+'"]').click()
            p.wait_for_timeout(340)
            title=p.locator('h1').inner_text()
            delta=p.evaluate('document.documentElement.scrollWidth-innerWidth')
            print(width,path,title,delta)
            assert delta<=1, (path,delta)
            if path=='patients':
                p.get_by_role('link',name='View profile ↗').first.click()
                for tab in ['Medical history','Vital signs','Treatment & diagnosis','Assigned staff','Admission history']:
                    p.get_by_role('button',name=tab,exact=True).click()
                    p.wait_for_timeout(120)
                p.wait_for_timeout(200)
            if path=='reports':
                for report in ['Discharges','Bed occupancy','Equipment availability','Equipment maintenance','Vital history','Emergency alerts','Patient risk','Department statistics','Admissions']:
                    p.locator('main select').first.select_option(report)
                with p.expect_download() as download:
                    p.get_by_text('Export CSV').click()
                assert 'Patient' in download.value.path().read_text(encoding='utf-8-sig')
                with p.expect_download(timeout=30000) as download:
                    p.get_by_text('Export PDF').click()
                assert download.value.path().read_bytes().startswith(b'%PDF')
    assert not errors, errors
    print('Browser smoke passed')
    b.close()
