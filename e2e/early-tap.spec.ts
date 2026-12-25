import { expect, signInAsDev, test } from "./session"

// A tap on the phone's sidebar button before the page hydrates is replayed once React owns it
// (src/components/ui/early-taps.tsx). The page's scripts are held back so the tap lands first.

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

// A tap on the sidebar button before the page's scripts have run isn't
// lost: the drawer opens once they have.
test("a tap before the page hydrates still opens the drawer", async ({
  page,
}) => {
  await signInAsDev(page)
  let release = () => {}
  const scripts = new Promise<void>((resolve) => (release = resolve))
  await page.route(/\.js(\?|$)/, async (route) => {
    await scripts
    await route.continue()
  })
  await page.goto("/", { waitUntil: "commit" })
  await page.getByRole("button", { name: "Open sidebar" }).tap()
  release()
  await expect(page.getByRole("dialog", { name: "Chats" })).toBeVisible()
})

// The tapped node may be replaced before React owns it (a client render over the server's HTML): the
// replay finds the button again by its mark, not by the node that was tapped.
test("a tap before hydration still opens the drawer when its button is replaced", async ({
  page,
}) => {
  await signInAsDev(page)
  let release = () => {}
  const scripts = new Promise<void>((resolve) => (release = resolve))
  await page.route(/\.js(\?|$)/, async (route) => {
    await scripts
    await route.continue()
  })
  await page.goto("/", { waitUntil: "commit" })
  await page.getByRole("button", { name: "Open sidebar" }).tap()
  await page.evaluate(() => {
    const old = document.getElementById("sidebar-trigger")
    old?.replaceWith(old.cloneNode(true))
  })
  release()
  await expect(page.getByRole("dialog", { name: "Chats" })).toBeVisible()
})
