/*!
 * @author TRACTION (iamtraction)
 * @copyright 2022
 */
import { APIUser, ButtonStyle, ComponentType, makeURLSearchParams, Message, Routes, Snowflake, userMention } from "discord.js";
import { Client } from "@bastion/tesseract";

import MessageComponents from "./components.js";
import { COLORS } from "./constants.js";

export const GIVEAWAY_REACTION = "🎉";

/** As many mentions as certainly fit in an embed field. */
export const MAX_GIVEAWAY_WINNERS = 40;

const ENDED = "GIVEAWAY ENDED";
const PAGE_SIZE = 100;

const drawing = new Set<Snowflake>();

export const hasGiveawayEnded = (message: Message): boolean => message.embeds[0]?.author?.name === ENDED;

// paged over rest, as the reaction's user manager would cache every entrant
const pickWinners = async (message: Message, count: number): Promise<Snowflake[]> => {
    const winners: Snowflake[] = [];
    let entrants = 0;
    let after: Snowflake;

    for (;;) {
        const users = await message.client.rest.get(
            Routes.channelMessageReaction(message.channelId, message.id, encodeURIComponent(GIVEAWAY_REACTION)),
            { query: makeURLSearchParams({ limit: PAGE_SIZE, after }) },
        ) as APIUser[];

        for (const user of users) {
            if (user.bot) continue;

            // reservoir sampling
            if (winners.length < count) {
                winners.push(user.id);
            } else {
                const slot = Math.floor(Math.random() * (entrants + 1));
                if (slot < count) winners[slot] = user.id;
            }

            entrants++;
        }

        // a short page isn't promised to be the last
        if (!users.length) return winners;

        after = users[users.length - 1].id;
    }
};

/**
 * Draws the winners of a giveaway and announces them in its message.
 * @param message The giveaway message.
 * @param locale The locale to announce the result in.
 * @returns Whether the result was announced. `false` means the message was left untouched.
 */
export const drawGiveaway = async (message: Message, locale: string): Promise<boolean> => {
    const giveawayEmbed = message.embeds[0];

    if (!giveawayEmbed || drawing.has(message.id)) return false;
    drawing.add(message.id);

    try {
        const winnerCount = Math.min(parseInt(giveawayEmbed.footer?.text.match(/^(\d+) /)?.[1]) || 1, MAX_GIVEAWAY_WINNERS);

        const winners = await pickWinners(message, winnerCount);

        await message.edit({
            embeds: [
                {
                    color: winners.length ? COLORS.SECONDARY : COLORS.RED,
                    author: {
                        name: ENDED,
                    },
                    title: giveawayEmbed.title,
                    description: (message.client as Client).locales.getText(locale, winners.length ? "giveawayWinners" : "giveawayNoWinners"),
                    fields: winners.length ? [
                        {
                            name: "Congratulations",
                            value: winners.map(userMention).join(" "),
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
    } finally {
        drawing.delete(message.id);
    }
};
