# Color Wars Cast: economics

## 1. What one viewer costs

Where the numbers come from: Langfuse project `color-wars-cast`, session (broadcast) ids `f922d051-d082-43c5-b8bd-d75a3d6ff8f9` (Orus) and `cb8a109d-4c31-4337-ae95-32b384fd1050` (Fenrir).
Game: `r01-s01` (red `Bot 4` vs blue `Bot 1`). Voice: `Orus`. Persona: `Chaz Blaze Brennan`.

| Number                                   | Value   | Where I found it                                                                                      |
| ---------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------- |
| Lines in the broadcast                   | 17      | Langfuse: generations in the trace                                                                    |
| Cost per line (average)                  | $0.0106 | Langfuse: trace cost / lines ($0.1798 / 17)                                                           |
| Cost per game (one 2-minute broadcast)   | $0.1798 | Langfuse: the trace's total cost                                                                      |
| Latency (update to first audio, average) | 973 ms  | Langfuse: the generations' latency (max 1,539 ms)                                                     |
| Audio seconds per game                   | 151.8 s | Langfuse metadata `audioSeconds`                                                                      |
| Cost per viewer-hour                     | $4.10   | Cost per game x (60 / game minutes): the broadcast ran 2.63 minutes, so $0.1798 x (60 / 2.63) = $4.10 |

Which part costs the most: text in, audio in, text out (thinking) or audio out?
Audio in costs the most: 35,784 tokens = $0.107, about 60% of the game. The model hears its own past lines again on every new line, so each line costs more than the last: the first line cost $0.0060 and the last $0.0161. Audio out is next ($0.047), then text in ($0.018) and thinking ($0.008).

## 2. Two voices or two personas

I compared: two voices, Orus and Fenrir, with the same persona on the same game (`r01-s01`).

|                               | Option A: Orus                                             | Option B: Fenrir                              |
| ----------------------------- | ---------------------------------------------------------- | --------------------------------------------- |
| Cost per game                 | $0.1798                                                    | $0.1969                                       |
| Cost per line                 | $0.0106                                                    | $0.0104                                       |
| Audio seconds per game        | 151.8                                                      | 154.0                                         |
| Latency (average)             | 973 ms                                                     | 991 ms                                        |
| Which sounded better, and why | Orus: it sounded better to me, a firmer play-by-play voice | Fenrir: more excitable, but I liked Orus more |

Which is cheaper? Which is better? Is the better one worth its cost?
Orus is cheaper per game ($0.18 vs $0.20, about 9% less) because it said 17 lines instead of 19, even though each line cost about the same. Orus also sounded better, so it is worth it: better and cheaper. I use Orus on the live site.

## 3. My price

Model: sponsor read (free tier) plus a subscription that removes the sponsor reads.

|                                       | Free tier (sponsor read)                 | Ad-free pass                    |
| ------------------------------------- | ---------------------------------------- | ------------------------------- |
| Price                                 | $0.40 per broadcast, paid by the sponsor | $9.99 per month, up to 20 games |
| Cost to serve that unit               | $0.18 (one broadcast)                    | $3.60 (20 x $0.1798)            |
| Gross margin = (price - cost) / price | (0.40 - 0.18) / 0.40 = 55%               | (9.99 - 3.60) / 9.99 = 64%      |

How I worked out the cost of one unit:
One broadcast cost $0.1798 in Langfuse. A pass holder who watches all 20 games costs 20 x $0.1798 = $3.60, about 53 minutes of viewing ($4.10 per viewer-hour). Without the 20-game cap, a fan who watches more than 55 games ($9.99 / $0.1798) a month would cost more than they pay.

Why a customer would pay this price:
Free viewers get a live, emotional play-by-play of every class game at no cost, and the sponsor reaches a hooked audience before each game. Fans who want just the game pay less than a streaming add-on to skip the sponsor reads.

What a viewer sees on my pricing page:
"Watch every Color Wars game free, called live by Chaz Blaze Brennan, with a short word from our sponsor before kickoff. Want it ad-free? Get the Cast Pass: $9.99 a month for up to 20 games, no sponsor reads."

## 4. One residual risk

Cost grows inside a game. The last line cost 2.7 times the first ($0.0060 to $0.0161), because the model re-hears its own audio on every line. My numbers come from one 2.6-minute game; a longer game, or a chattier persona with more lines, would cost more than linear, and the $0.40 sponsor price or the 20-game pass could stop covering it. What I would do: watch the cost per broadcast in Langfuse every week, cap the lines per game (or restart the session halfway through a long game so the old audio is dropped), and raise the sponsor price if the average broadcast passes $0.25.
