"""Every finished beast by its id in shared/data/beasts.js."""
from canines import scrub_hound
from dinos import domehead, glass_raptor
from hero import ember_drake
from heavy import club_tail, mist_kelpie, mud_hog, plateback, sun_manticore, wild_aurochs
from tall import crag_wing, dawn_phoenix, frost_wyvern, harpies, tyrant_king
from great import bone_dragon, hydra, old_mountain, sky_dragon, snap_mole
from special import lantern_moth, nettle_bees, shell_crab, starling_cloud, stone_worm, twin_adders
from low import dust_hare, moss_toad, river_otter, thistle_hog
from mythic import nine_tails, three_horn, white_unicorn
from small import bristle_boar, marsh_lynx, stripe_skunk, yap_jackal
from winged import comet_pegasus, storm_griffin
from wild import long_elk, loam_digger, mossback

TRIAL = dict(ember_drake=ember_drake, scrub_hound=scrub_hound, domehead=domehead, glass_raptor=glass_raptor, mossback=mossback, long_elk=long_elk, loam_digger=loam_digger,
             bristle_boar=bristle_boar, marsh_lynx=marsh_lynx, yap_jackal=yap_jackal, stripe_skunk=stripe_skunk,
             dust_hare=dust_hare, river_otter=river_otter, thistle_hog=thistle_hog, moss_toad=moss_toad,
             nine_tails=nine_tails, white_unicorn=white_unicorn, three_horn=three_horn,
             storm_griffin=storm_griffin, comet_pegasus=comet_pegasus,
             wild_aurochs=wild_aurochs, mud_hog=mud_hog, club_tail=club_tail, plateback=plateback, sun_manticore=sun_manticore, mist_kelpie=mist_kelpie,
             tyrant_king=tyrant_king, frost_wyvern=frost_wyvern, crag_wing=crag_wing, dawn_phoenix=dawn_phoenix, harpies=harpies,
             sky_dragon=sky_dragon, hydra=hydra, bone_dragon=bone_dragon, old_mountain=old_mountain, snap_mole=snap_mole,
             twin_adders=twin_adders, shell_crab=shell_crab, lantern_moth=lantern_moth, starling_cloud=starling_cloud, nettle_bees=nettle_bees, stone_worm=stone_worm)

from truth import TRUE  # noqa: E402  the true forms: <id>_true, on the skeleton of <id>

TRIAL.update(TRUE)
