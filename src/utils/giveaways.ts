/*!
 * @author TRACTION (iamtraction)
 * @copyright 2022
 */
import { APIUser, ButtonStyle, ComponentType, makeURLSearchParams, Message, Routes, Snowflake, userMention } from "discord.js";
import { Client } from "@bastion/tesseract";

import * as arrays from "./arrays.js";
import MessageComponents from "./components.js";
import { COLORS } from "./constants.js";

export const GIVEAWAY_REACTION = "🎉";

/** As many mentions as certainly fit in an embed field. */
export const MAX_GIVEAWAY_WINNERS = 40;

const ENDED = "GIVEAWAY ENDED";
const PAGE_SIZE = 100;

// bounds the member requests of a draw whose entrants have mostly left
const MAX_CANDIDATES = 1_000;
const MEMBERS_PER_REQUEST = 100;
// the default keeps a draw waiting for two minutes
const MEMBERS_TIMEOUT = 15e3;

const locked = new Set<Snowflake>();

export const hasGiveawayEnded = (message: Message): boolean => message.embeds[0]?.author?.name === ENDED;

/**
 * Runs a task on a giveaway, unless another one is already running on it.
 * @param giveaway The ID of the giveaway message.
 * @param task The task to run.
 * @returns What the task resolved to, or `false` when it didn't run.
 */
export const withGiveawayLock = async (giveaway: Snowflake, task: () => Promise<boolean>): Promise<boolean> => {
    if (locked.has(giveaway)) return false;
    locked.add(giveaway);

    try {
        return await task();
    } finally {
        locked.delete(giveaway);
    }
};

// paged over rest, as the reaction's user manager would cache every entrant
const sampleEntrants = async (message: Message): Promise<Snowflake[]> => {
    const sample: Snowflake[] = [];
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
            if (sample.length < MAX_CANDIDATES) {
                sample.push(user.id);
            } else {
                const slot = Math.floor(Math.random() * (entrants + 1));
                if (slot < MAX_CANDIDATES) sample[slot] = user.id;
            }

            entrants++;
        }

        // a short page isn't promised to be the last
        if (!users.length) return sample;

        after = users[users.length - 1].id;
    }
};

const pickWinners = async (message: Message<true>, count: number): Promise<Snowflake[]> => {
    // oversampled, as the entrants who've left the server can't win
    const candidates = await sampleEntrants(message);
    const winners: Snowflake[] = [];

    // the sample isn't in a random order
    arrays.shuffle(candidates);

    for (const batch of arrays.chunks(candidates, MEMBERS_PER_REQUEST)) {
        const members = await message.guild.members.fetch({ user: batch, time: MEMBERS_TIMEOUT });

        winners.push(...batch.filter(id => members.has(id)));

        if (winners.length >= count) break;
    }

    return winners.slice(0, count);
};

/**
 * Draws the winners of a giveaway and announces them in its message.
 * Doesn't guard against a concurrent draw of the same giveaway.
 * @param message The giveaway message.
 * @param locale The locale to announce the result in.
 * @returns Whether the result was announced. `false` means the message was left untouched.
 */
export const drawGiveaway = async (message: Message<true>, locale: string): Promise<boolean> => {
    const giveawayEmbed = message.embeds[0];

    if (!giveawayEmbed) return false;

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
};
