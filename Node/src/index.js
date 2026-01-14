import "dotenv/config";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  ModalBuilder,
  PermissionsBitField,
  TextInputBuilder,
  TextInputStyle,
} from "discord.js";

import { initDb, getPanel, upsertPanel } from "./db.js";
import { verifyTransaction } from "./verify.js";

const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID;
const CUSTOMER_ROLE_ID = process.env.CUSTOMER_ROLE_ID;
const VERIFY_CHANNEL_ID = process.env.VERIFY_CHANNEL_ID;

if (!DISCORD_TOKEN) throw new Error("Missing DISCORD_TOKEN");
if (!GUILD_ID) throw new Error("Missing GUILD_ID");
if (!CUSTOMER_ROLE_ID) throw new Error("Missing CUSTOMER_ROLE_ID");
if (!VERIFY_CHANNEL_ID) throw new Error("Missing VERIFY_CHANNEL_ID");

const VERIFY_BUTTON_ID = "verify_button_v1";
const VERIFY_MODAL_ID = "verify_modal_v1";
const VERIFY_INPUT_ID = "verify_txn_input_v1";

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
});

function buildPanelEmbed() {
  return new EmbedBuilder()
    .setTitle("Verification")
    .setDescription("Click Verify and enter your transaction ID to get your role.");
}

function buildPanelComponents() {
  const btn = new ButtonBuilder()
    .setCustomId(VERIFY_BUTTON_ID)
    .setLabel("Verify")
    .setStyle(ButtonStyle.Success);

  return [new ActionRowBuilder().addComponents(btn)];
}

function buildVerifyModal() {
  const input = new TextInputBuilder()
    .setCustomId(VERIFY_INPUT_ID)
    .setLabel("Transaction ID")
    .setPlaceholder("txn_abc123")
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(64);

  const row = new ActionRowBuilder().addComponents(input);

  return new ModalBuilder()
    .setCustomId(VERIFY_MODAL_ID)
    .setTitle("Verify Access")
    .addComponents(row);
}

async function ensureVerifyPanel(guild) {
  const channel = guild.channels.cache.get(String(VERIFY_CHANNEL_ID));
  if (!channel) return;

  const panel = await getPanel(String(guild.id));
  if (panel) {
    const [savedChannelId, savedMessageId] = panel;

    if (String(savedChannelId) === String(VERIFY_CHANNEL_ID)) {
      try {
        const msg = await channel.messages.fetch(String(savedMessageId));
        await msg.edit({
          content: null,
          embeds: [buildPanelEmbed()],
          components: buildPanelComponents(),
        });
        return;
      } catch {
        // falls through to recreate
      }
    }
  }

  const msg = await channel.send({
    embeds: [buildPanelEmbed()],
    components: buildPanelComponents(),
  });

  await upsertPanel(String(guild.id), String(channel.id), String(msg.id));
}

async function tryAssignRole(interaction) {
  const guild = interaction.guild;
  if (!guild) {
    await interaction.reply({ content: "Guild not found.", ephemeral: true });
    return;
  }

  const role = guild.roles.cache.get(String(CUSTOMER_ROLE_ID));
  if (!role) {
    await interaction.reply({
      content: "Customer role not found. Check CUSTOMER_ROLE_ID.",
      ephemeral: true,
    });
    return;
  }

  const me = guild.members.me;
  if (!me) {
    await interaction.reply({ content: "Bot member not resolved.", ephemeral: true });
    return;
  }

  if (!me.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
    await interaction.reply({
      content: "Bot is missing Manage Roles permission.",
      ephemeral: true,
    });
    return;
  }

  if (role.position >= me.roles.highest.position) {
    await interaction.reply({
      content: "Bot role is lower than the role it is trying to assign. Move the bot role above the customer role.",
      ephemeral: true,
    });
    return;
  }

  const member = await guild.members.fetch(interaction.user.id).catch(() => null);
  if (!member) {
    await interaction.reply({ content: "Could not resolve member.", ephemeral: true });
    return;
  }

  await member.roles.add(role, "Purchase verification");
  await interaction.reply({ content: "Verified.", ephemeral: true });
}

client.once(Events.ClientReady, async () => {
  await initDb();

  const guild = await client.guilds.fetch(String(GUILD_ID)).catch(() => null);
  if (guild) {
    await ensureVerifyPanel(guild);
  }

  console.log(`Bot online as ${client.user?.tag}`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (interaction.isButton() && interaction.customId === VERIFY_BUTTON_ID) {
    await interaction.showModal(buildVerifyModal());
    return;
  }

  if (interaction.isModalSubmit() && interaction.customId === VERIFY_MODAL_ID) {
    const txnId = (interaction.fields.getTextInputValue(VERIFY_INPUT_ID) || "").trim();
    const userId = String(interaction.user.id);

    const [ok, result] = await verifyTransaction(txnId, userId);

    if (!ok) {
      await interaction.reply({ content: String(result), ephemeral: true });
      return;
    }

    await tryAssignRole(interaction);
    return;
  }

  if (interaction.isChatInputCommand() && interaction.commandName === "verify") {
    const txnId = (interaction.options.getString("txn_id", true) || "").trim();
    const userId = String(interaction.user.id);

    const [ok, result] = await verifyTransaction(txnId, userId);

    if (!ok) {
      await interaction.reply({ content: String(result), ephemeral: true });
      return;
    }

    await tryAssignRole(interaction);
  }
});

client.login(DISCORD_TOKEN);
