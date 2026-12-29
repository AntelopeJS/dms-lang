import { z } from "zod";
import { messageCheck } from "../../utils/message-check";
import { BOOLEAN, MAX_TEXT_LENGTH, STRINGS, textPort } from "../fields";
import { dataNode, nodeTexts, objectSchema } from "../support";

const ID = "lang.check-message";
const texts = nodeTexts("data", ID);

const input = z.object({
  baseText: z.string().max(MAX_TEXT_LENGTH).default(""),
  text: z.string().max(MAX_TEXT_LENGTH),
});

export const checkMessageData = dataNode({
  id: ID,
  icon: "i-ph-shield-check",
  inputSchema: objectSchema(
    {
      baseText: textPort(MAX_TEXT_LENGTH, texts.hint("baseText")),
      text: textPort(MAX_TEXT_LENGTH, texts.hint("text")),
    },
    ["text"],
  ),
  outputSchema: objectSchema({
    hasIssue: BOOLEAN,
    compiles: BOOLEAN,
    problems: STRINGS,
    missingParams: STRINGS,
    unknownParams: STRINGS,
    pluralFormsDiffer: BOOLEAN,
    extraSpaces: BOOLEAN,
    isEmpty: BOOLEAN,
  }),
  input,
  evaluate(request) {
    return { ...messageCheck(request.baseText, request.text) };
  },
});
