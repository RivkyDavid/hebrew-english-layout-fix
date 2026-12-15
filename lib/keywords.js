'use strict';
// Programming keywords and very common identifiers across popular languages.
const list = `
abstract and any arguments array as assert async await auto base bool boolean break byte case catch char checked class const constexpr continue
debugger decimal declare def default delegate delete del do double dynamic elif else enum event except explicit export extends extern
false final finally fixed float for foreach from func function get global goto if implements implicit import in include inline instanceof
int interface internal is lambda let lock long match mod module mut namespace native new nil none nonlocal not null number object of operator
or out override package params pass print private protected pub public raise readonly ref register return sbyte sealed self set short signed
sizeof static strictfp string struct super switch synchronized template this throw throws trait true try type typedef typeof uint ulong
union unsigned unsafe ushort using var virtual void volatile where while with yield echo require require_once include_once foreach endif
endforeach elseif then done esac function local export readonly unset select insert update from where join inner outer left right group by
order having limit offset values into create table drop alter index primary key foreign references distinct count sum avg min max like
between exists union all case when end begin commit rollback
console log error warn info debug window document math json parse stringify promise resolve reject then map filter reduce push pop shift
unshift splice slice length keys values entries assign freeze keys props state component render return use effect ref memo context provider
html head body div span script style link meta title input button form label select option textarea table tr td th thead tbody img src href
alt class id name value type width height color margin padding border display flex grid position absolute relative fixed top bottom left right
font size weight background content none block inline auto important hover focus active before after
println printf scanf main args system out string list dict tuple set range len str int float input open close read write append extend items
lambda yield async await range enumerate zip sorted reversed isinstance super init self cls kwargs
fmt chan go defer fallthrough package import struct interface map make new append len cap
fn impl mod crate pub use mut ref match loop move where trait enum
`;
module.exports = new Set(list.split(/\s+/).filter(Boolean).map((w) => w.toLowerCase()));
