// Type check only, never imported: each stand-in must offer what its bridge does.
import type * as server from './serverBridge.ts'
import type * as serverOff from './serverBridge.disabled.ts'
import type * as client from './clientBridge.ts'
import type * as clientOff from './clientBridge.disabled.ts'
import type * as ui from '../../app/uno/uiBridge'
import type * as uiOff from '../../app/uno/uiBridge.disabled'

type Names<T>=Record<keyof T,unknown>
type Offers<Off extends Names<Live>,Live>=Off

export type Checks=[
  Offers<typeof serverOff,typeof server>,
  Offers<typeof clientOff,typeof client>,
  Offers<typeof uiOff,typeof ui>,
  Offers<typeof server,typeof serverOff>,
  Offers<typeof client,typeof clientOff>,
  Offers<typeof ui,typeof uiOff>,
]
