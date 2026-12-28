#include "engine.h"
#include <stdio.h>
#include <stdlib.h>

// Private pipe protocol. Hex keeps arbitrary token bytes on a single line.
static void emit(const char *bytes, size_t length, MiniStats stats, void *data)
{
    (void)data;
    printf("+%.2f ", stats.tokens_per_second);
    for (size_t i = 0; i < length; ++i)
        printf("%02x", (unsigned char)bytes[i]);
    putchar('\n');
}

int main(void)
{
    setvbuf(stdout, NULL, _IOLBF, 0);
    atomic_bool cancel = false;
    const char *error = NULL;
    MiniOptions options = {.model_path = getenv("MINI_MODEL"), .context = 8192,
                           .threads = 2, .max_tokens = 1024, .quiet_backend = true,
                           .seed = 412};
    if (!options.model_path) return 1;
    MiniEngine *engine = mini_open(&options, &cancel, &error);
    if (!engine) {
        printf("!%s\n", error ? error : "Model unavailable");
        return 1;
    }
    char prompt[MINI_QUESTION_BYTES], grammar[8192];
    unsigned size, rules, limit;
    while (scanf("%u %u %u", &size, &rules, &limit) == 3 && getchar() == '\n') {
        if (size >= sizeof(prompt) || rules >= sizeof(grammar) ||
            fread(prompt, 1, size, stdin) != size ||
            fread(grammar, 1, rules, stdin) != rules) break;
        prompt[size] = grammar[rules] = 0;
        mini_reset(engine);
        MiniResult result = mini_generate_grammar(engine, prompt, rules ? grammar : NULL,
                                                  limit, true, &cancel, emit, NULL);
        if (result.error) printf("!%s\n", result.error);
        else puts(result.status == MINI_LIMIT ? "limit" : "done");
    }
    mini_close(engine);
    return 0;
}
