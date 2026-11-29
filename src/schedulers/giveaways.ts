/*!
 * @author TRACTION (iamtraction)
 * @copyright 2022
 */
import { DiscordAPIError, RESTJSONErrorCodes } from "discord.js";
import { Logger, Scheduler } from "@bastion/tesseract";

import GiveawayModel, { Giveaway } from "../models/Giveaway.js";
import * as arrays from "../utils/arrays.js";
import { drawGiveaway, hasGiveawayEnded, withGiveawayLock } from "../utils/giveaways.js";

const CONCURRENCY = 8;

class GiveawayScheduler extends Scheduler {
    constructor() {
        super("giveaways", "0 */15 * * * *");   // every 15th minute
    }

    public async exec(): Promise<void> {
        try {
            // check whether the client is ready
            if (!this.client.isReady()) return;

            // check whether the guild cache is empty
            if (!this.client.guilds.cache.size) return;

            // identify giveaways which've reached their timeout
            const giveawayDocuments = await GiveawayModel.find({
                guild: { $in: [ ...this.client.guilds.cache.keys() ] },
                ends: {
                    $lte: new Date(),
                },
            });

            for (const batch of arrays.chunks(giveawayDocuments, CONCURRENCY)) {
                await Promise.all(batch.map(async giveawayDocument => {
                    try {
                        // locked before the message is fetched, so it can't go stale before the draw
                        if (await withGiveawayLock(giveawayDocument._id, () => this.end(giveawayDocument))) {
                            // removed as soon as it's over, so a later failure can't get it drawn again
                            await GiveawayModel.deleteOne({ _id: giveawayDocument._id });
                        }
                    } catch (e) {
                        Logger.error(e);
                    }
                }));
            }
        } catch (e) {
            Logger.error(e);
        }
    }

    /** Resolves to whether the giveaway is over, and not to be retried. */
    private async end(giveawayDocument: Giveaway): Promise<boolean> {
        // identify the guild for the giveaway
        const guild = this.client.guilds.cache.get(giveawayDocument.guild);

        if (!guild) return false;

        // identify the channel for the giveaway
        const channel = await guild.channels.fetch(giveawayDocument.channel).catch((e: Error) => e);

        // check whether the giveaway's channel is actually gone
        if (channel instanceof Error) {
            return channel instanceof DiscordAPIError && channel.code === RESTJSONErrorCodes.UnknownChannel;
        }

        if (!channel?.isTextBased()) return false;

        // identify the giveaway message
        const giveawayMessage = await channel.messages.fetch(giveawayDocument._id).catch((e: Error) => e);

        // check whether the giveaway message is actually gone
        if (giveawayMessage instanceof Error) {
            return giveawayMessage instanceof DiscordAPIError && giveawayMessage.code === RESTJSONErrorCodes.UnknownMessage;
        }

        // suppressed, so there's nothing to announce in, or drawn while this sweep was getting here
        if (!giveawayMessage.embeds.length || hasGiveawayEnded(giveawayMessage)) return true;

        return drawGiveaway(giveawayMessage, guild.preferredLocale);
    }
}

export { GiveawayScheduler as Scheduler };
