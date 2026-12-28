# LFM3 Multi-Agents on Linux

Follow the [installation instructions](../README.md) and open [the local app](http://127.0.0.1:3210). Stop the server with Ctrl+C in the terminal that started it. This single-user server has no authentication. Keep it on the loopback interface of a trusted computer.

## Set up the model

In **Settings**, enter the local path of a trusted LFM3 GGUF file. Saving checks that the file exists. The first generation checks model compatibility. At startup, `MINI_MODEL` takes priority over the saved path, followed by the old terminal preference. Set `PORT` to change the default port of 3210.

## Use a team

1. Describe your goal and select **Create team**.
2. Review roles under **Configure**. You can add or remove agents, edit the goal, set conversation facts or delete the team.
3. **Live** automatically follows the current speakers during generation and switches to the synthesis when the team finishes. **Parallel** shows up to three threads depending on window width. Use the arrows to move between agents. Focus a thread or choose **Single agent** to read it in detail. **Answer** opens by default and shows one final response per turn. Each answer identifies its author or the contributors to a team synthesis. The latest synthesis also appears below the parallel threads.
4. **Auto routing** picks specialists for each message. Separate independent tasks with “and” or “et”. Use “then” or “puis” to pass work to another specialist. Click a name above the threads to inspect that step. Choose **All agents** to broadcast or select a specific recipient. Changing the view alone does not change delivery. Press Enter to send, Shift+Enter for a line break. While replies stream, type another message and press Enter to queue it. **Unqueue** returns it to editing. **Stop** keeps the question and any partial replies and returns queued text to the composer. An unsent draft or queued message lives only in this tab until sent.
5. Expand **Shared context** to inspect the goal and working facts. Use **Configure** to correct them. Changes to these fields start fresh working memory while keeping old threads readable. Click a team name to expand or collapse its chats. Use **+** beside the team name to start with separate history and facts. Empty chats without facts are discarded on switching. **Delete chat** removes the current conversation. **Configure → Delete team** removes every conversation in that team. Removing an agent hides its thread.

The interface is in English. Replies follow the latest request's language where possible. Agents generate text only. Verify generated assumptions and calculations before using them.

## Storage and testing

Teams and messages remain in the original unencrypted database at `~/.local/share/lfm3-studio/studio.sqlite` for compatibility. Set `LFM_DATA` to choose another directory. Stop the app before copying the database.

After building, run the browser test with Playwright Chromium installed or set `CHROME` to the Chromium executable. It uses a temporary directory and port 3437.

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
