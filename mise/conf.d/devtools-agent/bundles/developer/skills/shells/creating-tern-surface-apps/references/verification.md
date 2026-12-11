# Verify a Surface app

Run scoped application checks after the final edit. Exercise the behaviour through the application's actual entry point. Use an isolated development pane and preserve the user's existing terminals.

## Required paths

1. In Tern, launch the app and observe its actual view. Invoke the primary action through pointer and keyboard paths. Confirm application state changes, not just event receipt.
2. Run with `TERN_TSP=0`. Check readable output and the intended interactive or noninteractive fallback. Verify that no raw protocol strings appear.
3. Redirect stdout and run without interactive stdin. Confirm clean output, meaningful exit status, and no blocked prompt. Exercise documented argument or stdin inputs for noninteractive use.
4. Cancel and quit. Confirm surface cleanup, restored echo and input modes, and no late TSP replies inserted into the shell.
5. For live views, exercise repeated updates, resize, and input while updates arrive. Confirm that the input loop continues processing acknowledgements and that rendering does not grow an unbounded queue.

Run each path the task names. Add only the applicable cases below.

| Feature | Additional proof |
| --- | --- |
| Form | Submitted values, cancellation, unavailable TSP, invalid input, keyboard submission |
| Remote support | Native rendering over ssh without relying on inherited `TERM_PROGRAM` |
| tmux support | Supported drawing session and clean fallback when unsupported |
| Optional kinds or features | Reduced capability reply and the corresponding fallback |
| Dynamic lists | Stable selection and handlers after insertion, removal, and reorder |
| Retained output | Correct final state after close and after the next shell prompt |
| Styling | Light and dark appearance, narrow pane, visible shortcuts, no clipped controls |

Use `TERN_TSP_RECORD` only when protocol evidence is needed. Read `tern docs protocol/operations` for current recording and replay instructions. Recordings can contain user input and output; keep them private and remove temporary recordings after diagnosis.

A plain-text or compile check does not prove the native surface. If Tern, ssh, or another required environment is unavailable, report the exact untested path.

