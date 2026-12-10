const db = require("../database");
const { finishGiveaway } = require("../utils/giveaway");

module.exports = (client) => {
    let checking = false;

    async function checkGiveaways() {
        if (checking) return;
        checking = true;
        try {
            const all = await db.all();
            const now = Date.now();
            const active = all.filter((entry) =>
                entry.id.startsWith("giveaway_") &&
                entry.value &&
                !entry.value.ended &&
                !entry.value.cancelled &&
                !entry.value.paused &&
                Number(entry.value.endTime) <= now
            );

            for (const entry of active) {
                try {
                    await finishGiveaway(client, entry.value);
                } catch (error) {
                    console.error(`Failed to auto-end giveaway ${entry.id}:`, error?.message || error);
                }
            }
        } catch (error) {
            console.error("GIVEAWAY MANAGER ERROR:", error?.message || error);
        } finally {
            checking = false;
        }
    }

    const timer = setInterval(checkGiveaways, 15000);
    timer.unref?.();
    void checkGiveaways();
};
