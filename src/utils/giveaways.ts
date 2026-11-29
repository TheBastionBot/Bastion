/*!
 * @author TRACTION (iamtraction)
 * @copyright 2022
 */
import { ButtonStyle, ComponentType, Message, User } from "discord.js";
import { Client, Logger } from "@bastion/tesseract";

import MessageComponents from "./components.js";
import { COLORS } from "./constants.js";

export const GIVEAWAY_REACTION = "🎉";

/**
 * Draws the winners of a giveaway and announces them in its message.
 * @param message The giveaway message.
 * @param locale The locale to announce the result in.
 * @returns Whether the result was announced. `false` means the message was left untouched.
 */
export const drawGiveaway = async (message: Message, locale: string): Promise<boolean> => {
    const giveawayEmbed = message.embeds[0];

    if (!giveawayEmbed) return false;

    const winnerCount = parseInt(giveawayEmbed.footer?.text.match(/^(\d+) /)?.[1]) || 1;
    let winners: User[] = [];

    const reaction = message.reactions.cache.get(GIVEAWAY_REACTION);

    if (reaction) {
        await reaction.users.fetch().catch(Logger.ignore);

        winners = reaction.users.cache.filter(u => !u.bot).random(winnerCount);
    }

    await message.edit({
        embeds: [
            {
                color: winners.length ? COLORS.SECONDARY : COLORS.RED,
                author: {
                    name: "GIVEAWAY ENDED",
                },
                title: giveawayEmbed.title,
                description: (message.client as Client).locales.getText(locale, winners.length ? "giveawayWinners" : "giveawayNoWinners"),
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
};
