# LFM3 Multi-Agents on Linux

Follow the [installation instructions](../README.md) and open [the local app](http://127.0.0.1:3210). Stop the server with Ctrl+C in the terminal that started it. This single-user server has no authentication. Keep it on the loopback interface of a trusted computer.

## Set up the model

In **Settings**, enter the local path of a trusted LFM3 GGUF file. Saving checks that the file exists. The first generation checks model compatibility. At startup, `MINI_MODEL` takes priority over the saved path, followed by the old terminal preference. Set `PORT` to change the default port of 3210.

## Use a team

1. Select **New team**, name the team and describe its shared goal. Give each agent a name and a description of its responsibilities. Use **Add agent** to include more specialists, then choose **Create team**. You can do this before selecting a GGUF.
2. Review roles under **Configure**. You can add or remove agents, edit the goal, set conversation facts or delete the team.
3. **Live** automatically follows the current speakers during generation and switches to the synthesis when the team finishes. **Parallel** shows up to three threads depending on window width. Use the arrows to move between agents. Focus a thread or choose **Single agent** to read it in detail. **Answer** opens by default and shows one final response per turn. Each answer identifies its author or the contributors to a team synthesis. The latest synthesis also appears below the parallel threads.
4. **Auto routing** picks specialists for each message. Separate independent tasks with “and” or “et”. Use “then” or “puis” to pass work to another specialist. Click a name above the threads to inspect that step. Choose **All agents** to broadcast or select a specific recipient. Changing the view alone does not change delivery. Press Enter to send, Shift+Enter for a line break. While replies stream, type another message and press Enter to queue it. **Unqueue** returns it to editing. **Stop** keeps the question and any partial replies and returns queued text to the composer. An unsent draft or queued message lives only in this tab until sent.
5. Expand **Shared context** to inspect the goal and working facts. Use **Configure** to correct them. Changes to these fields start fresh working memory while keeping old threads readable. Click a team name to expand or collapse its chats. Use **+** beside the team name to start with separate history and facts. Empty chats without facts are discarded on switching. **Delete chat** removes the current conversation. The trash icon beside a team name and **Configure → Delete team** both ask for confirmation before removing the team and its conversations. Removing an agent hides its thread.

The interface is in English. Replies follow the latest request's language where possible. Agents generate text only. Verify generated assumptions and calculations before using them.

## Autonomous work

Choose a work mode beside the recipient before sending a message. The recipient still determines who participates.

- **Auto review** uses a single pass for short, simple requests routed to one specialist. Teams and more involved requests get a draft and at least one revision.
- **Autonomous** adds a separate critique between the draft and revision, including when addressing just one agent. Use **All agents** to involve the entire team. Include concrete acceptance criteria in the question.
- **Direct** runs each selected agent once. Multiple contributions still get a synthesis.

**Max rounds** defaults to 8 and accepts 3 through 100. After the initial phases, a local reviewer can request another revision. Work stops on acceptance, a repeated set of contributions, the round limit or **Stop**. Approval is a model judgment. The application cannot run code, test claims against external sources or guarantee accuracy.

Open the round count under the question to see review notes and the stopping reason. In **Answer**, expand a name within a round to inspect the actual contribution. Rejected syntheses appear as **Proposed answer** in their original round. **Parallel** shows each specialist's drafts, critiques and revisions. The final synthesis uses the latest contributions.

The timer includes planning, search, generation and review. Completed and stopped tasks keep their duration beneath the question.

You can switch to **Settings** or **Modules**, reload the page or close the tab. The Node server continues the current task. Return with **Open run** or use **Stop run** in the sidebar. Keep the server and machine running. Server shutdown interrupts the task and preserves the latest checkpoint. Only submitted work runs in the background. Leaving a conversation discards unsent drafts and locally queued messages.

## Resources

**Settings → Resources** shows the estimated number of agents for the next task, CPU load inside and outside model workers, available RAM, active workers, queued work and current token rates. The dashboard refreshes roughly every two seconds. A team can contain more agents than the execution limit. Independent agents wait for a free slot and dependent steps run in order.

**Auto · Balanced** is the default for new installations. Existing manual choices are preserved. Auto checks CPU time and available RAM before each task and again before a parallel group when the last check is at least three seconds old. It lets running groups finish. Closing an idle browser tab may have little impact. Starting a video export can change the next decision substantially.

On the tested eight-thread laptop, Auto chooses two workers when at least six logical CPUs are free and one under heavier load. If memory is too low even for one context, free RAM before retrying. A manual setting overrides CPU balancing and remains subject to the memory budget. Each worker uses two CPU threads. A limit above the recommendation can slow every agent and make desktop apps less responsive. The [local concurrency tests](optimization/worker-capacity.md) show how performance changes with load.

## Optional web search

Enable **Modules → DuckDuckGo** to let the local model select keywords from the current message. Use `/web Linux` to request a specific query. Search is off by default. When enabled, terms from your message can leave the computer. Keep confidential information out of messages or disable the module. Each task shares one lookup across specialists and revisions. Expand DuckDuckGo under the question to inspect the query and sources. The app reads snippets. It does not open linked pages. If the HTML service blocks a request, instant answers can provide limited background or no results. Verify time-sensitive claims independently.

## Storage and testing

Teams and messages remain in the original unencrypted database at `~/.local/share/lfm3-studio/studio.sqlite` for compatibility. Set `LFM_DATA` to choose another directory. Stop the app before copying the database. Keep exports outside the repository. Git ignores SQLite files and the web/data, web/examples and web/exports directories. This cannot protect deliberately force-added files or copies elsewhere.

After building, run the browser test with Playwright Chromium installed or set `CHROME` to the Chromium executable. The tests use temporary directories and ports 3437, 3438, 3441 and 3443–3445. Set both CHROME and MINI_MODEL for all browser tests.

```sh
MINI_MODEL=/path/to/LFM3-1.7B-Q4_K_M.gguf npm --prefix web test
```

## Benchmark

Use the separate benchmark with LFM3 1.7B Q4_K_M and an ordinary prompt.

```sh
cmake --build build-web --target LFM3ngine-bench --parallel 4
model=/path/to/LFM3-1.7B-Q4_K_M.gguf
./build-web/LFM3ngine-bench --model "$model" --threads 4 --context 4096 \
  --seed 2026 --max-tokens 128 --prompt "Explain how the Linux page cache works."
```

Pass `--prompt` multiple times to reuse the context across turns. To compare
builds, save the baseline executable and run both binaries with identical
arguments, alternating which one runs first. Compare the median decode rates
and use `cmp` on the captured standard output to check for identical replies.

Use `--report-every 32` to measure each block of 32 decode intervals after
the first token. CPU is process time divided by wall time, so 300% means
three logical CPUs on average. Context is the occupied token count at the
end of the block. The figures exclude prompt processing.

Use `--max-tokens` to cap a benchmark explicitly. With hidden reasoning
enabled, a short cap can expire before the model finishes reasoning and
leave no visible text.
