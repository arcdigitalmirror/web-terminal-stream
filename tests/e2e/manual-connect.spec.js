// @ts-check
const { test, expect } = require('@playwright/test');
const { WsRecorder } = require('./helpers/ws-recorder');

// READONLY commands only — see helpers/terminal.js safety note.

test('manual connect: no WebSocket until the Connect overlay is clicked', async ({ page }) => {
    const recorder = new WsRecorder(page);

    await page.goto('/admin/e2e-manual');
    await expect(page.locator('.stream-web-terminal')).toBeVisible();

    // A manual pane must not open any socket on its own.
    await page.waitForTimeout(2000);
    expect(recorder.sockets.length).toBe(0);

    await page.locator('[data-connect-overlay] button').click();

    await recorder.waitForSocketCount(1);
    await recorder.waitForText(0, /\$/);

    await page.locator('.stream-web-terminal').click();
    await page.keyboard.type('echo wts-e2e-manual-$((50+5))\n');

    await recorder.waitForText(0, /wts-e2e-manual-55/);
});

test('reconnecting starts with an empty screen and scrollback', async ({ page }) => {
    let connections = 0;
    await page.routeWebSocket(url => url.searchParams.has('token'), socket => {
        socket.send(++connections === 1 ? 'OLD-HISTORY\r\n'.repeat(100) + 'OLD-SCREEN' : 'NEW-PROMPT');
    });

    await page.goto('/admin/e2e-manual');
    const pane = page.locator('.stream-web-terminal');
    const output = () => pane.evaluate(el => {
        const buffer = window.Alpine.$data(el).terminal?.buffer.active;
        if (!buffer) return '';
        return Array.from({ length: buffer.length }, (_, row) => buffer.getLine(row).translateToString(true)).join('\n').trimEnd();
    });

    await pane.locator('[data-connect-overlay] button').click();
    await expect.poll(output).toContain('OLD-SCREEN');
    await pane.getByRole('button', { name: 'Disconnect', exact: true }).click();
    await pane.locator('[data-connect-overlay] button').click();
    await expect.poll(output).toBe('NEW-PROMPT');
});
