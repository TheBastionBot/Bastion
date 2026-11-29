/*!
 * @author TRACTION (iamtraction)
 * @copyright 2022
 */
import { ApplicationCommandOptionType, ButtonStyle, ChatInputCommandInteraction, ComponentType, PermissionFlagsBits } from "discord.js";
import { Client, Command, Logger } from "@bastion/tesseract";

import GiveawayModel from "../models/Giveaway.js";
import MessageComponents from "../utils/components.js";
import { COLORS, isPublicBastion } from "../utils/constants.js";
import { GIVEAWAY_REACTION, MAX_GIVEAWAY_WINNERS } from "../utils/giveaways.js";
import { checkFeature, Feature, getPremiumTier, premiumFeatureUpsell, premiumLimitUpsell } from "../utils/premium.js";

class GiveawayCommand extends Command {
    /** The default reaction for participating. */
    private reaction: string;

    constructor() {
        super({
            name: "giveaway",
            description: "Run giveaways in the server.",
            options: [
                {
                    type: ApplicationCommandOptionType.String,
                    name: "title",
                    description: "The title for the giveaway.",
                    required: true,
                },
                {
                    type: ApplicationCommandOptionType.String,
                    name: "description",
                    description: "The description for the giveaway.",
                },
                {
                    type: ApplicationCommandOptionType.Integer,
                    name: "winners",
                    description: "The number of winners for the giveaway.",
                    min_value: 1,
                    max_value: MAX_GIVEAWAY_WINNERS,
                },
                {
                    type: ApplicationCommandOptionType.Integer,
                    name: "timer",
                    description: "Number of hours the giveaway should run.",
                    min_value: 1,
                    max_value: 720,
                },
            ],
            userPermissions: [ PermissionFlagsBits.ManageGuild ],
        });

        this.reaction = GIVEAWAY_REACTION;
    }

    public async exec(interaction: ChatInputCommandInteraction<"cached">): Promise<unknown> {
        await interaction.deferReply();
        const title = interaction.options.getString("title");
        const description = interaction.options.getString("description");
        const winners = interaction.options.getInteger("winners") || 1;
        const timer = interaction.options.getInteger("timer");

        // check for limits
        if (timer && isPublicBastion(interaction.client.user.id)) {
            const tier = await getPremiumTier(interaction.guild.ownerId);
            const giveawayTimerLimit = checkFeature(tier, Feature.GiveawayTimeout) as number;
            const timedGiveawaysAvailable = giveawayTimerLimit > 0;

            if (timer > giveawayTimerLimit) {
                return await interaction.editReply(timedGiveawaysAvailable
                    ? premiumLimitUpsell(interaction, "premiumLimitGiveawayTimer", giveawayTimerLimit, tier)
                    : premiumFeatureUpsell(interaction, "premiumFeatureTimedGiveaways", tier));
            }

            // find active giveaways in the server
            const activeGiveawayCount = await GiveawayModel.countDocuments({
                guild: interaction.guild.id,
                ends: {
                    $gte: new Date(),
                },
            });
            const giveawaysLimit = checkFeature(tier, Feature.TimedGiveaways) as number;
            if (activeGiveawayCount >= giveawaysLimit) {
                return await interaction.editReply(premiumLimitUpsell(interaction, "premiumLimitGiveaways", giveawaysLimit, tier));
            }
        }

        // calculate end date
        const expectedEndDate = timer ? new Date(Date.now() + timer * 36e5) : null;

        const giveaway = await interaction.editReply({
            embeds: [
                {
                    color: COLORS.PRIMARY,
                    author: {
                        name: "GIVEAWAY!",
                    },
                    title: title,
                    description: description || (interaction.client as Client).locales.getText(interaction.guildLocale, "giveawayParticipate", { reaction: this.reaction }),
                    footer: {
                        text: `${ winners } Winners`,
                    },
                    timestamp: expectedEndDate?.toISOString(),
                },
            ],
            components: [
                {
                    type: ComponentType.ActionRow,
                    components: [
                        {
                            type: ComponentType.Button,
                            label: "End Giveaway",
                            style: ButtonStyle.Secondary,
                            customId: MessageComponents.GiveawayEndButton,
                        },
                    ],
                },
            ],
        });

        if (expectedEndDate) {
            // create the giveaway document
            await GiveawayModel.create({
                _id: giveaway.id,
                channel: giveaway.channelId,
                guild: giveaway.guildId,
                winners: winners,
                ends: expectedEndDate,
            });
        }

        await giveaway.react(this.reaction).catch(Logger.ignore);
    }
}

export { GiveawayCommand as Command };
