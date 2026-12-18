const { EmbedBuilder } = require("discord.js");

async function resolveTarget(message, args, client) {
    // Replying is supported for this read-only command, including users no longer in the server.
    if (message.reference?.messageId) {
        const replied = await message.fetchReference().catch(() => null);
        if (replied?.author?.id) {
            const member = await message.guild.members.fetch(replied.author.id).catch(() => null);
            const user = member?.user || await client.users.fetch(replied.author.id).catch(() => replied.author);
            if (user) return { user, member };
        }
    }

    const input = String(args[0] || "").trim();
    if (!input) return { user: message.author, member: message.member };

    const mention = input.match(/^<@!?(\\d+)>$/);
    const id = mention?.[1] || (/^\\d{15,22}$/.test(input) ? input : null);

    if (id) {
        const member = await message.guild.members.fetch(id).catch(() => null);
        const user = member?.user || await client.users.fetch(id).catch(() => null);
        return user ? { user, member } : null;
    }

    // Username lookup is limited to users currently in this server.
    const query = input.replace(/^@/, "").toLowerCase();
    const matches = await message.guild.members.fetch({ query, limit: 10 }).catch(() => null);
    if (!matches) return null;

    const exact = matches.filter(member =>
        [member.user.username, member.user.globalName, member.displayName]
            .filter(Boolean)
            .some(name => name.toLowerCase() === query)
    );

    if (exact.size !== 1) return null;
    const member = exact.first();
    return { user: member.user, member };
}

module.exports = {
    name: "userinfo",

    async execute(message, args, client) {
        const target = await resolveTarget(message, args, client);

        if (!target) {
            return message.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor("#ED4245")
                        .setDescription("<:WarningIcon:1514708751385497721> User not found. Mention a server member, provide their ID, or use their exact username.")
                ]
            });
        }

        const { user, member } = target;
        const created = Math.floor(user.createdTimestamp / 1000);
        const joined = member?.joinedTimestamp
            ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>`
            : "Not in this server";

        const roles = member
            ? member.roles.cache.filter(r => r.id !== message.guild.id).map(r => r.toString())
            : [];
        const topRole = member ? member.roles.highest.toString() : "Not in server";
        const perms = member ? member.permissions.toArray().slice(0, 6).join(", ") : "";
        const voice = member?.voice.channel
            ? member.voice.channel.toString()
            : "Not in a voice channel";
        const boosting = member?.premiumSince ? "Boosting" : "Not boosting";
        const nickname = member?.nickname || "None";
        const acknowledgement = message.guild.ownerId === user.id
            ? "Server Owner"
            : member ? "Member" : "Not in server";

        const embed = new EmbedBuilder()
            .setColor("#D3D3D3")
            .setAuthor({
                name: `${user.username}'s info`,
                iconURL: user.displayAvatarURL({ dynamic: true })
            })
            .setThumbnail(user.displayAvatarURL({ dynamic: true, size: 1024 }))
            .setDescription(
`<:search:1523258723974381580> __**General**__
> **Name :** ${user.username}
> **ID :** ${user.id}
> **Nickname :** ${nickname}
> **Is Bot :** ${user.bot ? "Yes" : "No"}
> **Account Created :** <t:${created}:R>
> **Server Joined :** ${joined}

<:mod1:1514699913919991839> __**Roles**__
> **Top Role :** ${topRole}
> **Total Roles :** ${roles.length}

<:general:1514699942181081261> __**Extras**__
> **Boosting :** ${boosting}
> **Voice :** ${voice}

<:admin:1514699907103985664> __**Key Perms**__
> ${perms || "None"}

<:crown:1514699539657920592> __**Acknowledgement**__
> ${acknowledgement}`
            );

        try {
            const fetchedUser = await user.fetch();
            if (fetchedUser.banner) {
                embed.setImage(
                    `https://cdn.discordapp.com/banners/${user.id}/${fetchedUser.banner}.png?size=1024`
                );
            }
        } catch (err) {
            console.log("Banner fetch error:", err);
        }

        embed.setFooter({
            text: `Requested by ${message.author.username} !! | ${new Date().toLocaleString()}`,
            iconURL: message.author.displayAvatarURL({ dynamic: true })
        });

        return message.reply({ embeds: [embed] });
    }
};
