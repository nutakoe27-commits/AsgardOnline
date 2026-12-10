"""Exercise player decisions in local training worlds. Uses the same setup as interface-layout.py."""
import os
import sys
from playwright.sync_api import sync_playwright, expect

origin = sys.argv[1].rstrip('/')


def visit_desk(page, kind):
    page.locator('#council-jump').select_option(kind)
    expect(page.locator('#sheet')).to_have_attribute('data-view', kind)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    for width, height in [(390, 844), (1440, 900)]:
        page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
        page.goto(origin + '/?training=trade')
        page.locator('#menu').click()
        for kind in ['science', 'policy']:
            visit_desk(page, kind)
            choices = page.locator('.study-options')
            next_choice = choices.locator('[data-bucket="actionable"] button').first
            name = next_choice.locator('strong').inner_text()
            choices.get_by_role('searchbox').fill(name)
            next_choice.click()
            inspector = page.locator('.study-inspector')
            expect(inspector.get_by_role('heading', name=name, exact=True)).to_be_visible()
            # Submit a real study or policy order and check the new plan in the catalogue.
            inspector.locator('.primary').click()
            expect(inspector.locator('.primary')).to_have_count(0)
            if width < 700:
                inspector.locator('[data-study-back]').click()
            expect(choices.get_by_role('searchbox')).to_have_value(name)
            expect(choices.locator('[data-bucket^="planned"] button[aria-pressed=true],'
                                   '[data-bucket="known"] button[aria-pressed=true]')).to_have_count(1)
        visit_desk(page, 'ranking')
        page.locator('.rank-record [data-act=diplo]').first.click()
        page.get_by_role('button', name='Торговля', exact=True).click()
        page.locator('.trade-permit summary').click()
        page.locator('#transit-fee').fill('7')
        page.get_by_role('button', name='Предложить проход').click()
        expect(page.get_by_text('Ваше предложение', exact=True)).to_be_attached()
        page.goto(origin + '/?training=guide')
        checklist = page.locator('#guide-checklist')
        checklist.click()
        expect(checklist).to_have_attribute('aria-expanded', 'false')
        expect(page.locator('#story-goals')).to_be_hidden()
        page.context.close()
    browser.close()
