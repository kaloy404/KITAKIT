<?php

namespace App\Models;

use CodeIgniter\Model;

/**
 * Certificate layout and eligibility rules (one per event).
 * Table: certificate_templates
 */
class CertificateTemplateModel extends Model
{
    protected $table            = 'certificate_templates';
    protected $primaryKey       = 'id';
    protected $useAutoIncrement = true;
    protected $returnType       = 'array';
    protected $useSoftDeletes   = false;
    protected $protectFields    = true;
    protected $allowedFields    = [
        'event_id',
        'image_path',
        'image_width',
        'image_height',
        'name_x',
        'name_y',
        'name_max_width',
        'name_font_size',
        'name_font_color',
        'name_align',
        'number_x',
        'number_y',
        'number_font_size',
        'min_checkins',
        'requires_evaluation',
    ];

    protected $useTimestamps = true;
    protected $dateFormat    = 'datetime';
    protected $createdField  = 'created_at';
    protected $updatedField  = 'updated_at';

    /**
     * Field casting (CodeIgniter 4.5+). Ignored on older versions.
     *
     * @var array<string, string>
     */
    protected array $casts = [
        'id'                  => 'int',
        'event_id'            => 'int',
        'image_width'         => 'int',
        'image_height'        => 'int',
        'name_x'              => 'int',
        'name_y'              => 'int',
        'name_max_width'      => '?int',
        'name_font_size'      => 'int',
        'number_x'            => '?int',
        'number_y'            => '?int',
        'number_font_size'    => '?int',
        'min_checkins'        => '?int',
        'requires_evaluation' => 'bool',
    ];
}
