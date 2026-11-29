/*!
 * @author TRACTION (iamtraction)
 * @copyright 2022
 */
import { ButtonStyle, ComponentType, DiscordAPIError, RESTJSONErrorCodes, User } from "discord.js";
import { Client, Logger, Scheduler } from "@bastion/tesseract";

import GiveawayModel, { Giveaway } from "../models/Giveaway.js";
import MessageComponents from "../utils/components.js";
import { COLORS } from "../utils/constants.js";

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

            for (const giveawayDocument of giveawayDocuments) {
                try {
                    // removed as soon as it's over, so a later failure can't get it drawn again
                    if (await this.end(giveawayDocument)) {
                        await GiveawayModel.deleteOne({ _id: giveawayDocument._id });
                    }
                } catch (e) {
                    Logger.error(e);
                }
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

        const giveawayEmbed = giveawayMessage.embeds[0];

        // suppressed, so there's nothing to announce in
        if (!giveawayEmbed) return true;

        // find giveaway winners
        const winnerDetails = giveawayEmbed.footer?.text.match(/^(\d+) .+/i);
        const winnerCount = parseInt(winnerDetails?.[1]) || 1;
        let winners: User[] = [];

        if (giveawayMessage.reactions.cache.has("🎉")) {
            // identify giveaway participants
            await giveawayMessage.reactions.cache.get("🎉").users.fetch().catch(Logger.ignore);

            // get random participants
            winners = giveawayMessage.reactions.cache.get("🎉").users.cache.filter(u => !u.bot).random(winnerCount);
        }

        // announce the result
        await giveawayMessage.edit({
            embeds: [
                {
                    color: winners.length ? COLORS.SECONDARY : COLORS.RED,
                    author: {
                        name: "GIVEAWAY ENDED",
                    },
                    title: giveawayEmbed.title,
                    description: (this.client as Client).locales.getText(guild.preferredLocale, winners.length ? "giveawayWinners" : "giveawayNoWinners"),
                    fields: winners.length ? [
                        {
                            name: "Congratulations",
                            value: winners.join(" "),
                        },
                    ] : [],
                    footer: {
                        text: winners.length ? `${ winnerCount } Winners` : "",
                    },
                    timestamp: new Date().toISOString(),
                },
            ],
            components: winners.length ? [
                {
                    type: ComponentType.ActionRow,
                    components: [
                        {
                            type: ComponentType.Button,
                            label: "Reroll Giveaway",
                            style: ButtonStyle.Secondary,
                            customId: MessageComponents.GiveawayEndButton,
                        },
                    ],
                },
            ] : [],
        });

        return true;
    }
}

export { GiveawayScheduler as Scheduler };
